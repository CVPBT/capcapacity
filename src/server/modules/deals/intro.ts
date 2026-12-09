import { TRPCError } from "@trpc/server";
import type {
  IntroductionStatus,
  Prisma,
  PrismaClient,
} from "@/generated/prisma/client";
import type { ProtectedContact } from "@/server/modules/contacts/parse";
import {
  type ActiveContractSummary,
  CURRENT_TERMS_VERSION,
  getActiveContractsForOrganizations,
  requireActiveContract,
} from "@/server/modules/contracts/service";
import { assertCanWriteManagedDeals } from "@/server/modules/deals/access";
import {
  canRevealContact,
  organizationContact,
} from "@/server/modules/deals/contacts";
import { isUniqueConstraintError } from "@/server/modules/deals/errors";
import type { PublicOrganization } from "@/server/modules/deals/presenters";
import {
  assertIntroductionTransition,
  InvalidStateTransitionError,
} from "@/server/modules/deals/state";
import {
  getIntroductionFeedbackState,
  type IntroductionFeedbackState,
} from "@/server/modules/feedback/service";
import {
  type ScoringDefinition,
  scorePair,
} from "@/server/modules/matching/score";
import { logger } from "@/server/platform/logger";
import { checkRateLimit } from "@/server/platform/rate-limit";

type Db = PrismaClient;

const INTRODUCTION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_LIST_SIZE = 100;
const REQUEST_RATE_LIMIT = 5;
const REQUEST_RATE_WINDOW_MS = 10 * 60 * 1000;

const organizationBlindSelect = {
  id: true,
  name: true,
  slug: true,
  createdAt: true,
  metadata: true,
} as const satisfies Prisma.OrganizationSelect;

const introductionSelect = {
  id: true,
  offerId: true,
  needId: true,
  requesterListingId: true,
  fromOrganizationId: true,
  toOrganizationId: true,
  requestedByUserId: true,
  message: true,
  status: true,
  fromTermsAcceptedAt: true,
  toTermsAcceptedAt: true,
  fromTermsVersion: true,
  toTermsVersion: true,
  termsAcknowledgedAt: true,
  termsAcknowledgedByUserId: true,
  contactRevealedAt: true,
  expiresAt: true,
  createdAt: true,
  updatedAt: true,
  offer: {
    select: {
      id: true,
      title: true,
      status: true,
      categoryId: true,
      category: {
        select: {
          _count: { select: { attributeDefinitions: true } },
        },
      },
    },
  },
  need: {
    select: {
      id: true,
      title: true,
      status: true,
      categoryId: true,
      category: {
        select: {
          _count: { select: { attributeDefinitions: true } },
        },
      },
    },
  },
  deal: { select: { id: true } },
  dealReport: {
    select: {
      id: true,
      status: true,
      amount: true,
      currency: true,
      commissionAmount: true,
      confirmedAt: true,
      invoiceStatus: true,
      reporterOrganizationId: true,
      createdAt: true,
    },
  },
  fromOrganization: { select: organizationBlindSelect },
  toOrganization: { select: organizationBlindSelect },
} as const satisfies Prisma.IntroductionSelect;

type IntroductionRecord = Prisma.IntroductionGetPayload<{
  select: typeof introductionSelect;
}>;

type IntroductionOrganizationRecord = IntroductionRecord["fromOrganization"];

export type IntroductionOrganizationContract = {
  termsVersion: string;
  acceptedAt: Date;
};

/**
 * Perfil mínimo de uma empresa que ainda não foi apresentada. Apenas país e
 * certificações: nome, dimensão, localização, contactos e reputação
 * nunca fazem parte do payload antes da aceitação.
 */
export type BlindCompanyProfile = {
  /** ISO 3166-1 alpha-2 code; null when the company has not set one. */
  country: string | null;
  certifications: string[];
};

export type IntroductionListingDto = {
  id: string;
  /**
   * O título só é revelado ao destinatário depois da aceitação, ou ao próprio
   * requerente. Antes disso, o destinatário analisa a proposta no ecrã de
   * matching através de `matchPath`.
   */
  title: string | null;
  kind: "offer" | "need";
  status: string;
};

export type IntroductionReportDto = {
  id: string;
  status: "REPORTED" | "CONFIRMED" | "DISPUTED" | "CANCELLED";
  amount: string;
  currency: string;
  commissionAmount: string;
  confirmedAt: Date | null;
  invoiceStatus: "PENDING" | "INVOICED" | "PAID" | "WAIVED";
  reporterOrganizationId: string;
  createdAt: Date;
};

export type IntroductionDto = {
  id: string;
  direction: "inbox" | "outbox";
  status: IntroductionStatus;
  message: string | null;
  /** Verdadeiro quando existe mensagem mas ainda não pode ser mostrada. */
  messageHidden: boolean;
  offer: { id: string; title: string; status: string } | null;
  need: { id: string; title: string; status: string } | null;
  /**
   * Listagem do requerente, quando existe. O título só aparece depois da
   * aceitação; antes disso existe `matchPath` para o destinatário analisar a
   * proposta no ecrã de matching.
   */
  requesterListing: IntroductionListingDto | null;
  /** Rota do par no ecrã de matching, quando ambos os lados estão ativos. */
  matchPath: string | null;
  dealId: string | null;
  /** Estado do negócio comunicado, quando já existe um. */
  report: IntroductionReportDto | null;
  /** True when the viewer's organization already reviewed this contact. */
  viewerFeedbackSubmitted: boolean;
  requestedByUserId: string | null;
  fromOrganization: PublicOrganization;
  toOrganization: PublicOrganization;
  counterpart: PublicOrganization;
  /**
   * Perfil cego da contraparte. Existe em pedidos enviados e recebidos ainda
   * não aceites; só uma introdução aceite revela as duas identidades.
   */
  counterpartBlind: BlindCompanyProfile | null;
  fromTermsAcceptedAt: Date | null;
  toTermsAcceptedAt: Date | null;
  fromTermsVersion: string | null;
  toTermsVersion: string | null;
  termsAcknowledgedAt: Date | null;
  termsAcknowledgedByUserId: string | null;
  fromOrganizationContract: IntroductionOrganizationContract | null;
  toOrganizationContract: IntroductionOrganizationContract | null;
  contactRevealedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type IntroductionWithContact = IntroductionDto & {
  contact: ProtectedContact | null;
};

export type IntroductionRequestContext = {
  isOwnListing: boolean;
  canRequest: boolean;
  /** Best active listing the viewer can use; null when none exists. */
  ownListing: { id: string; title: string; kind: "offer" | "need" } | null;
  reason: "OWN_LISTING" | null;
};

const listingCategorySelect = {
  category: {
    select: {
      attributeDefinitions: {
        select: {
          key: true,
          name: true,
          dataType: true,
          unit: true,
          isRequired: true,
        },
      },
    },
  },
} as const;

const targetListingSelect = {
  id: true,
  organizationId: true,
  status: true,
  categoryId: true,
  attributes: true,
  ...listingCategorySelect,
} as const;

function effectiveStatus(record: {
  status: IntroductionStatus;
  expiresAt: Date;
}): IntroductionStatus {
  if (
    record.status === "REQUESTED" &&
    record.expiresAt.getTime() <= Date.now()
  ) {
    return "EXPIRED";
  }

  return record.status;
}

function transitionConflict(error: unknown): never {
  if (error instanceof InvalidStateTransitionError) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Transição de estado inválida para a introdução.",
      cause: error,
    });
  }

  throw error;
}

function loadContracts(
  db: Db,
  records: IntroductionRecord[],
): Promise<Map<string, ActiveContractSummary>> {
  return getActiveContractsForOrganizations(
    db,
    records.flatMap((record) => [
      record.fromOrganizationId,
      record.toOrganizationId,
    ]),
  );
}

function contractSummary(
  contracts: Map<string, ActiveContractSummary>,
  organizationId: string,
): IntroductionOrganizationContract | null {
  const contract = contracts.get(organizationId);

  return contract
    ? { termsVersion: contract.termsVersion, acceptedAt: contract.acceptedAt }
    : null;
}

function parseOrganizationMetadata(
  metadata: string | null,
): Record<string, unknown> {
  if (!metadata) {
    return {};
  }

  try {
    const parsed: unknown = JSON.parse(metadata);

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Metadados inválidos equivalem a um perfil vazio.
  }

  return {};
}

function normalizeCountry(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const country = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(country) ? country : null;
}

function normalizeCertifications(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const certifications = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && item.length <= 80);

  return [...new Set(certifications)].slice(0, 20);
}

function buildBlindProfiles(
  organizations: IntroductionOrganizationRecord[],
): Map<string, BlindCompanyProfile> {
  const uniqueOrganizations = new Map<string, IntroductionOrganizationRecord>(
    organizations.map((organization) => [organization.id, organization]),
  );
  const profiles = new Map<string, BlindCompanyProfile>();

  for (const organization of uniqueOrganizations.values()) {
    const metadata = parseOrganizationMetadata(organization.metadata);

    profiles.set(organization.id, {
      country: normalizeCountry(metadata.country),
      certifications: normalizeCertifications(metadata.certifications),
    });
  }

  return profiles;
}

function loadBlindProfiles(
  records: IntroductionRecord[],
  organizationId: string,
): Map<string, BlindCompanyProfile> {
  const counterparts = records
    .filter((record) => {
      const status = effectiveStatus(record);
      return status !== "ACCEPTED" && status !== "CANCELLED";
    })
    .map((record) =>
      record.fromOrganizationId === organizationId
        ? record.toOrganization
        : record.fromOrganization,
    );

  return buildBlindProfiles(counterparts);
}

function toPublicOrganization(organization: {
  id: string;
  name: string;
  slug: string;
}): PublicOrganization {
  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
  };
}

function redactedOrganization(): PublicOrganization {
  return { id: "", name: "", slug: "" };
}

type RequesterListingRecord = {
  id: string;
  title: string;
  status: string;
  organizationId: string;
  categoryId: string;
  kind: "offer" | "need";
};

async function loadRequesterListings(
  db: Db,
  records: IntroductionRecord[],
): Promise<Map<string, RequesterListingRecord>> {
  const ids = [
    ...new Set(
      records
        .map((record) => record.requesterListingId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  if (ids.length === 0) {
    return new Map();
  }

  const [offers, needs] = await Promise.all([
    db.offer.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        title: true,
        status: true,
        organizationId: true,
        categoryId: true,
      },
    }),
    db.need.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        title: true,
        status: true,
        organizationId: true,
        categoryId: true,
      },
    }),
  ]);
  const listings = new Map<string, RequesterListingRecord>();

  for (const offer of offers) {
    listings.set(offer.id, { ...offer, kind: "offer" });
  }

  for (const need of needs) {
    listings.set(need.id, { ...need, kind: "need" });
  }

  return listings;
}

function matchPathFor(
  record: IntroductionRecord,
  requesterListings: Map<string, RequesterListingRecord>,
): string | null {
  const requester = record.requesterListingId
    ? requesterListings.get(record.requesterListingId)
    : null;

  if (
    !requester ||
    requester.organizationId !== record.fromOrganizationId ||
    requester.status !== "ACTIVE"
  ) {
    return null;
  }

  if (record.offer) {
    if (
      record.offer.status !== "ACTIVE" ||
      requester.kind !== "need" ||
      requester.categoryId !== record.offer.categoryId ||
      record.offer.category._count.attributeDefinitions === 0
    ) {
      return null;
    }

    return `/matches/${record.offer.id}/${requester.id}`;
  }

  if (record.need) {
    if (
      record.need.status !== "ACTIVE" ||
      requester.kind !== "offer" ||
      requester.categoryId !== record.need.categoryId ||
      record.need.category._count.attributeDefinitions === 0
    ) {
      return null;
    }

    return `/matches/${requester.id}/${record.need.id}`;
  }

  return null;
}

function toIntroductionReportDto(
  report: NonNullable<IntroductionRecord["dealReport"]>,
): IntroductionReportDto {
  return {
    id: report.id,
    status: report.status,
    amount: report.amount.toFixed(2),
    currency: report.currency,
    commissionAmount: report.commissionAmount.toFixed(2),
    confirmedAt: report.confirmedAt,
    invoiceStatus: report.invoiceStatus,
    reporterOrganizationId: report.reporterOrganizationId,
    createdAt: report.createdAt,
  };
}

function toIntroductionDto(
  record: IntroductionRecord,
  organizationId: string,
  contracts: Map<string, ActiveContractSummary>,
  feedbackState: Map<string, IntroductionFeedbackState> | null = null,
  blindProfiles: Map<string, BlindCompanyProfile> = new Map(),
  requesterListings: Map<string, RequesterListingRecord> = new Map(),
): IntroductionDto {
  const isFrom = record.fromOrganizationId === organizationId;
  const status = effectiveStatus(record);
  // Antes da aceitação, a contraparte fica cega em ambas as direções. Depois
  // de aceite, a identidade continua conhecida mesmo que a introdução seja
  // cancelada.
  const counterpartIsBlind = status !== "ACCEPTED" && status !== "CANCELLED";
  const counterpartOrganization = isFrom
    ? record.toOrganization
    : record.fromOrganization;
  const fromOrganization = isFrom
    ? toPublicOrganization(record.fromOrganization)
    : counterpartIsBlind
      ? redactedOrganization()
      : toPublicOrganization(record.fromOrganization);
  const toOrganization = !isFrom
    ? toPublicOrganization(record.toOrganization)
    : counterpartIsBlind
      ? redactedOrganization()
      : toPublicOrganization(record.toOrganization);
  const counterpart = isFrom ? toOrganization : fromOrganization;
  const viewerFeedbackSubmitted =
    (status === "ACCEPTED" || status === "CANCELLED") &&
    (feedbackState?.get(record.id)?.viewerSubmitted ?? false);
  const requesterListingRecord = record.requesterListingId
    ? requesterListings.get(record.requesterListingId)
    : null;
  // A listagem do requerente só é associada quando pertence à organização que
  // enviou o pedido. O destinatário recebe o par e o título só depois de
  // aceitar; antes disso usa `matchPath`.
  const requesterListing =
    requesterListingRecord?.organizationId === record.fromOrganizationId
      ? {
          id: requesterListingRecord.id,
          // O requerente vê sempre a sua listagem; o destinatário só a vê
          // depois de aceitar, ou através do ecrã de matching.
          title:
            isFrom || status === "ACCEPTED" || status === "CANCELLED"
              ? requesterListingRecord.title
              : null,
          kind: requesterListingRecord.kind,
          status: requesterListingRecord.status,
        }
      : null;

  return {
    id: record.id,
    direction: isFrom ? "outbox" : "inbox",
    status,
    // A mensagem só é revelada depois da aceitação. O remetente vê sempre a
    // própria mensagem; o destinatário só a recebe depois de aceitar. Um
    // cancelamento não volta a esconder o que já foi revelado.
    message:
      status === "ACCEPTED" || status === "CANCELLED" || isFrom
        ? record.message
        : null,
    messageHidden:
      Boolean(record.message) &&
      status !== "ACCEPTED" &&
      status !== "CANCELLED" &&
      !isFrom,
    offer: record.offer
      ? {
          id: record.offer.id,
          title: record.offer.title,
          status: record.offer.status,
        }
      : null,
    need: record.need
      ? {
          id: record.need.id,
          title: record.need.title,
          status: record.need.status,
        }
      : null,
    requesterListing,
    matchPath: matchPathFor(record, requesterListings),
    dealId: record.deal?.id ?? null,
    report: record.dealReport
      ? toIntroductionReportDto(record.dealReport)
      : null,
    viewerFeedbackSubmitted,
    // O requerente é o próprio visualizador num pedido enviado; só o
    // requerente da contraparte fica oculto num pedido recebido.
    requestedByUserId:
      isFrom || !counterpartIsBlind ? record.requestedByUserId : null,
    fromOrganization,
    toOrganization,
    counterpart,
    counterpartBlind: counterpartIsBlind
      ? (blindProfiles.get(counterpartOrganization.id) ?? null)
      : null,
    fromTermsAcceptedAt: record.fromTermsAcceptedAt,
    toTermsAcceptedAt: record.toTermsAcceptedAt,
    fromTermsVersion: record.fromTermsVersion,
    toTermsVersion: record.toTermsVersion,
    termsAcknowledgedAt: record.termsAcknowledgedAt,
    termsAcknowledgedByUserId:
      isFrom || !counterpartIsBlind ? record.termsAcknowledgedByUserId : null,
    fromOrganizationContract: contractSummary(
      contracts,
      record.fromOrganizationId,
    ),
    toOrganizationContract: contractSummary(contracts, record.toOrganizationId),
    contactRevealedAt: record.contactRevealedAt,
    expiresAt: record.expiresAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

async function contactForIntroduction(
  db: Db,
  record: IntroductionRecord,
  organizationId: string,
  contracts: Map<string, ActiveContractSummary>,
): Promise<ProtectedContact | null> {
  const canReveal = canRevealContact(record, {
    from: contracts.has(record.fromOrganizationId),
    to: contracts.has(record.toOrganizationId),
  });

  if (!canReveal) {
    return null;
  }

  const counterpartOrganizationId =
    record.fromOrganizationId === organizationId
      ? record.toOrganizationId
      : record.fromOrganizationId;

  const organization = await db.organization.findUnique({
    where: { id: counterpartOrganizationId },
    select: { metadata: true },
  });

  return organizationContact(organization?.metadata ?? null);
}

function buildActiveIntroductionKey(args: {
  fromOrganizationId: string;
  toOrganizationId: string;
  offerId: string | null;
  needId: string | null;
}): string {
  const organizations = [args.fromOrganizationId, args.toOrganizationId]
    .sort()
    .join("|");
  const listings = [args.offerId, args.needId]
    .filter((id): id is string => Boolean(id))
    .sort()
    .join("|");

  return `${organizations}::${listings}`;
}

// Tenta encontrar a melhor listagem ativa do requerente do tipo oposto, para
// enriquecer o par e o matching. É opcional: sem listagem, o pedido continua
// válido e a introdução guarda apenas a listagem alvo.
async function findRequesterListingMatch(args: {
  db: Db;
  organizationId: string;
  target: {
    kind: "offer" | "need";
    categoryId: string;
    attributes: Prisma.JsonValue | null;
    definitions: ScoringDefinition[];
  };
}): Promise<{
  id: string;
  title: string;
  kind: "offer" | "need";
} | null> {
  const { db, organizationId, target } = args;
  const ownKind = target.kind === "offer" ? "need" : "offer";

  if (target.definitions.length > 0) {
    const ownListings =
      ownKind === "need"
        ? await db.need.findMany({
            where: {
              organizationId,
              status: "ACTIVE",
              categoryId: target.categoryId,
            },
            select: { id: true, title: true, attributes: true },
          })
        : await db.offer.findMany({
            where: {
              organizationId,
              status: "ACTIVE",
              categoryId: target.categoryId,
            },
            select: { id: true, title: true, attributes: true },
          });

    let best: { id: string; title: string; ranking: number } | null = null;

    for (const own of ownListings) {
      const score =
        target.kind === "offer"
          ? scorePair(
              { attributes: target.attributes },
              { attributes: own.attributes },
              target.definitions,
            )
          : scorePair(
              { attributes: own.attributes },
              { attributes: target.attributes },
              target.definitions,
            );

      if (score && (!best || score.rankingScore > best.ranking)) {
        best = { id: own.id, title: own.title, ranking: score.rankingScore };
      }
    }

    if (best) {
      return { id: best.id, title: best.title, kind: ownKind };
    }
  }

  const fallback =
    ownKind === "need"
      ? await db.need.findFirst({
          where: { organizationId, status: "ACTIVE" },
          select: { id: true, title: true },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        })
      : await db.offer.findFirst({
          where: { organizationId, status: "ACTIVE" },
          select: { id: true, title: true },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        });

  return fallback ? { ...fallback, kind: ownKind } : null;
}

async function loadTargetListing(args: {
  db: Db;
  offerId?: string;
  needId?: string;
}) {
  return args.offerId
    ? args.db.offer.findUnique({
        where: { id: args.offerId },
        select: targetListingSelect,
      })
    : args.db.need.findUnique({
        where: { id: args.needId },
        select: targetListingSelect,
      });
}

export async function requestIntroduction(args: {
  db: Db;
  organizationId: string;
  userId: string;
  role: string;
  input: {
    offerId?: string;
    needId?: string;
    message?: string;
    /** Reminder confirmation: the organization contract is signed already. */
    acknowledgeTerms?: boolean;
    /** Legacy fields kept only so older clients can still be rejected cleanly. */
    acceptTerms?: true;
    termsVersion?: string;
  };
}): Promise<IntroductionDto> {
  const { db, organizationId, userId, role, input } = args;
  assertCanWriteManagedDeals(role);
  await requireActiveContract(db, organizationId);

  if (input.acknowledgeTerms !== true) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "TERMS_ACKNOWLEDGEMENT_REQUIRED",
    });
  }

  const wantsOffer = Boolean(input.offerId);
  const wantsNeed = Boolean(input.needId);

  if (wantsOffer === wantsNeed) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Indique exatamente uma oferta ou uma necessidade.",
    });
  }

  const listing = await loadTargetListing({
    db,
    offerId: input.offerId,
    needId: input.needId,
  });

  if (!listing || listing.status !== "ACTIVE") {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  if (listing.organizationId === organizationId) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Não é possível pedir uma introdução à própria organização.",
    });
  }

  const requesterListing = await findRequesterListingMatch({
    db,
    organizationId,
    target: {
      kind: input.offerId ? "offer" : "need",
      categoryId: listing.categoryId,
      attributes: listing.attributes,
      definitions: listing.category.attributeDefinitions as ScoringDefinition[],
    },
  });

  const requesterListingId = requesterListing?.id ?? null;

  const rate = checkRateLimit(
    `managed-deals:intro:${organizationId}:${listing.organizationId}`,
    REQUEST_RATE_LIMIT,
    REQUEST_RATE_WINDOW_MS,
  );

  if (!rate.ok) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message:
        "Demasiados pedidos de introdução para esta empresa. Tente novamente mais tarde.",
    });
  }

  const now = new Date();
  const offerId = input.offerId ?? requesterListingId;
  const needId = input.needId ?? requesterListingId;
  const activeKey = buildActiveIntroductionKey({
    fromOrganizationId: organizationId,
    toOrganizationId: listing.organizationId,
    offerId,
    needId,
  });

  const legacyListingFilter = input.offerId
    ? { offerId: input.offerId }
    : { needId: input.needId };

  const duplicate = await db.introduction.findFirst({
    where: {
      OR: [
        { activeKey },
        {
          fromOrganizationId: organizationId,
          toOrganizationId: listing.organizationId,
          ...legacyListingFilter,
          status: { in: ["REQUESTED", "ACCEPTED"] },
        },
      ],
    },
    select: { id: true, status: true, expiresAt: true },
    orderBy: { createdAt: "desc" },
  });

  if (duplicate) {
    if (
      duplicate.status === "REQUESTED" &&
      duplicate.expiresAt.getTime() <= now.getTime()
    ) {
      await db.introduction.updateMany({
        where: { id: duplicate.id, status: "REQUESTED" },
        data: { status: "EXPIRED", activeKey: null },
      });
    } else {
      throw new TRPCError({
        code: "CONFLICT",
        message:
          duplicate.status === "ACCEPTED"
            ? "Já existe uma introdução aceite para este par de publicações."
            : "Já existe uma introdução ativa para esta publicação.",
      });
    }
  }

  let introduction: IntroductionRecord;

  try {
    introduction = await db.introduction.create({
      data: {
        ...legacyListingFilter,
        requesterListingId,
        fromOrganizationId: organizationId,
        toOrganizationId: listing.organizationId,
        requestedByUserId: userId,
        message: input.message?.trim() || null,
        status: "REQUESTED",
        termsAcknowledgedAt: now,
        termsAcknowledgedByUserId: userId,
        expiresAt: new Date(now.getTime() + INTRODUCTION_TTL_MS),
        activeKey,
      },
      select: introductionSelect,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "Já existe uma introdução ativa para este par de publicações.",
      });
    }

    throw error;
  }

  logger.info("managed_deals.introduction_requested", {
    introductionId: introduction.id,
    fromOrganizationId: introduction.fromOrganizationId,
    toOrganizationId: introduction.toOrganizationId,
    listingKind: introduction.offerId ? "offer" : "need",
    listingId: introduction.offerId ?? introduction.needId,
    termsVersion: CURRENT_TERMS_VERSION,
    termsAcknowledged: true,
  });

  const [contracts, requesterListings] = await Promise.all([
    loadContracts(db, [introduction]),
    loadRequesterListings(db, [introduction]),
  ]);

  return toIntroductionDto(
    introduction,
    organizationId,
    contracts,
    null,
    new Map(),
    requesterListings,
  );
}

// Estado do CTA de interesse numa listagem do mercado. O router valida o
// contrato antes de chamar este serviço: aqui só se resolve a listagem alvo
// e a melhor listagem ativa do requerente.
export async function getIntroductionRequestContext(args: {
  db: Db;
  organizationId: string;
  input: { offerId?: string; needId?: string };
}): Promise<IntroductionRequestContext> {
  const { db, organizationId, input } = args;
  const wantsOffer = Boolean(input.offerId);
  const wantsNeed = Boolean(input.needId);

  if (wantsOffer === wantsNeed) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Indique exatamente uma oferta ou uma necessidade.",
    });
  }

  const listing = await loadTargetListing({
    db,
    offerId: input.offerId,
    needId: input.needId,
  });

  if (!listing || listing.status !== "ACTIVE") {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  if (listing.organizationId === organizationId) {
    return {
      isOwnListing: true,
      canRequest: false,
      ownListing: null,
      reason: "OWN_LISTING",
    };
  }

  const ownListing = await findRequesterListingMatch({
    db,
    organizationId,
    target: {
      kind: input.offerId ? "offer" : "need",
      categoryId: listing.categoryId,
      attributes: listing.attributes,
      definitions: listing.category.attributeDefinitions as ScoringDefinition[],
    },
  });

  return {
    isOwnListing: false,
    canRequest: true,
    ownListing,
    reason: null,
  };
}

export async function listIntroductions(args: {
  db: Db;
  organizationId: string;
  direction: "inbox" | "outbox" | "all";
  status?: IntroductionStatus;
}): Promise<IntroductionDto[]> {
  const { db, organizationId, direction, status } = args;
  await requireActiveContract(db, organizationId);
  const now = new Date();

  const directionFilter =
    direction === "inbox"
      ? { toOrganizationId: organizationId }
      : direction === "outbox"
        ? { fromOrganizationId: organizationId }
        : {
            OR: [
              { fromOrganizationId: organizationId },
              { toOrganizationId: organizationId },
            ],
          };

  const statusFilter =
    status === "EXPIRED"
      ? {
          OR: [
            { status: "EXPIRED" as const },
            {
              status: "REQUESTED" as const,
              expiresAt: { lte: now },
            },
          ],
        }
      : status === "REQUESTED"
        ? { status: "REQUESTED" as const, expiresAt: { gt: now } }
        : status
          ? { status }
          : {};

  const records = await db.introduction.findMany({
    where: { ...directionFilter, ...statusFilter },
    select: introductionSelect,
    orderBy: { createdAt: "desc" },
    take: MAX_LIST_SIZE,
  });
  const [contracts, feedbackState, blindProfiles, requesterListings] =
    await Promise.all([
      loadContracts(db, records),
      getIntroductionFeedbackState(
        db,
        organizationId,
        records.map((record) => record.id),
      ),
      loadBlindProfiles(records, organizationId),
      loadRequesterListings(db, records),
    ]);

  return records.map((record) =>
    toIntroductionDto(
      record,
      organizationId,
      contracts,
      feedbackState,
      blindProfiles,
      requesterListings,
    ),
  );
}

export async function getIntroduction(args: {
  db: Db;
  organizationId: string;
  introductionId: string;
}): Promise<IntroductionWithContact> {
  const { db, organizationId, introductionId } = args;
  await requireActiveContract(db, organizationId);

  let record = await db.introduction.findFirst({
    where: {
      id: introductionId,
      OR: [
        { fromOrganizationId: organizationId },
        { toOrganizationId: organizationId },
      ],
    },
    select: introductionSelect,
  });

  if (!record) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  const [contracts, feedbackState, blindProfiles] = await Promise.all([
    loadContracts(db, [record]),
    getIntroductionFeedbackState(db, organizationId, [record.id]),
    loadBlindProfiles([record], organizationId),
  ]);
  const bothContracts =
    contracts.has(record.fromOrganizationId) &&
    contracts.has(record.toOrganizationId);

  // Uma introdução pode ter sido aceite antes de a segunda empresa assinar.
  // A revelação é retomada assim que ambas as condições se verificam, sem
  // devolver contactos antes disso.
  if (
    record.status === "ACCEPTED" &&
    !record.contactRevealedAt &&
    bothContracts
  ) {
    const revealedAt = new Date();

    await db.introduction.updateMany({
      where: {
        id: introductionId,
        status: "ACCEPTED",
        contactRevealedAt: null,
      },
      data: { contactRevealedAt: revealedAt },
    });

    record = { ...record, contactRevealedAt: revealedAt };
  }

  const contact = await contactForIntroduction(
    db,
    record,
    organizationId,
    contracts,
  );

  const requesterListings = await loadRequesterListings(db, [record]);

  return {
    ...toIntroductionDto(
      record,
      organizationId,
      contracts,
      feedbackState,
      blindProfiles,
      requesterListings,
    ),
    contact,
  };
}

export async function acceptIntroduction(args: {
  db: Db;
  organizationId: string;
  userId: string;
  role: string;
  introductionId: string;
  /** Legacy fields: accepted for compatibility but no longer used. */
  acceptTerms?: true;
  termsVersion?: string;
}): Promise<IntroductionDto> {
  const { db, organizationId, userId, role, introductionId } = args;
  await requireActiveContract(db, organizationId);
  assertCanWriteManagedDeals(role);

  const introduction = await db.introduction.findUnique({
    where: { id: introductionId },
    select: {
      id: true,
      fromOrganizationId: true,
      toOrganizationId: true,
      status: true,
      contactRevealedAt: true,
      expiresAt: true,
    },
  });

  // Não revelar a existência de introduções de outras organizações.
  if (
    !introduction ||
    (introduction.fromOrganizationId !== organizationId &&
      introduction.toOrganizationId !== organizationId)
  ) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  // O pedido do requerente é a primeira aprovação; só a empresa destinatária
  // pode dar a segunda. Sem isto, o remetente conseguiria aceitar o próprio
  // pedido e desbloquear contactos sem a contraparte concordar.
  if (introduction.toOrganizationId !== organizationId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Só a empresa destinatária pode aceitar a introdução.",
    });
  }

  if (introduction.status !== "REQUESTED") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "A introdução já não está pendente.",
    });
  }

  const now = new Date();

  if (introduction.expiresAt.getTime() <= now.getTime()) {
    await db.introduction.updateMany({
      where: { id: introductionId, status: "REQUESTED" },
      data: { status: "EXPIRED", activeKey: null },
    });

    throw new TRPCError({
      code: "CONFLICT",
      message: "A introdução expirou.",
    });
  }

  try {
    assertIntroductionTransition(introduction.status, "ACCEPTED");
  } catch (error) {
    transitionConflict(error);
  }

  const contracts = await getActiveContractsForOrganizations(db, [
    introduction.fromOrganizationId,
    introduction.toOrganizationId,
  ]);
  const bothContracts =
    contracts.has(introduction.fromOrganizationId) &&
    contracts.has(introduction.toOrganizationId);

  const updated = await db.$transaction(async (tx) => {
    const result = await tx.introduction.updateMany({
      where: {
        id: introductionId,
        status: "REQUESTED",
        expiresAt: { gt: now },
      },
      data: {
        status: "ACCEPTED",
        // O contacto só é revelado quando ambas as empresas têm contrato
        // ativo. A revelação pode ser retomada por `getIntroduction` se a
        // segunda empresa assinar depois desta aceitação.
        contactRevealedAt: bothContracts
          ? (introduction.contactRevealedAt ?? now)
          : null,
      },
    });

    if (result.count !== 1) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "A introdução foi alterada entretanto.",
      });
    }

    return tx.introduction.findUniqueOrThrow({
      where: { id: introductionId },
      select: introductionSelect,
    });
  });

  logger.info("managed_deals.introduction_accepted", {
    introductionId: updated.id,
    fromOrganizationId: updated.fromOrganizationId,
    toOrganizationId: updated.toOrganizationId,
    actorUserId: userId,
    status: updated.status,
    termsVersion: CURRENT_TERMS_VERSION,
    contractsActive: bothContracts,
    contactRevealed: canRevealContact(updated, {
      from: contracts.has(updated.fromOrganizationId),
      to: contracts.has(updated.toOrganizationId),
    }),
  });

  const requesterListings = await loadRequesterListings(db, [updated]);

  return toIntroductionDto(
    updated,
    organizationId,
    contracts,
    null,
    new Map(),
    requesterListings,
  );
}

export async function declineIntroduction(args: {
  db: Db;
  organizationId: string;
  userId: string;
  role: string;
  introductionId: string;
}): Promise<IntroductionDto> {
  const { db, organizationId, userId, role, introductionId } = args;
  await requireActiveContract(db, organizationId);
  assertCanWriteManagedDeals(role);

  const introduction = await db.introduction.findUnique({
    where: { id: introductionId },
    select: {
      id: true,
      fromOrganizationId: true,
      toOrganizationId: true,
      status: true,
      expiresAt: true,
    },
  });

  if (
    !introduction ||
    (introduction.fromOrganizationId !== organizationId &&
      introduction.toOrganizationId !== organizationId)
  ) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  if (introduction.status !== "REQUESTED") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "A introdução já não está pendente.",
    });
  }

  const now = new Date();
  const nextStatus: IntroductionStatus =
    introduction.expiresAt.getTime() <= now.getTime() ? "EXPIRED" : "DECLINED";

  try {
    assertIntroductionTransition(introduction.status, nextStatus);
  } catch (error) {
    transitionConflict(error);
  }

  const result = await db.introduction.updateMany({
    where: { id: introductionId, status: "REQUESTED" },
    data: { status: nextStatus, activeKey: null },
  });

  if (result.count !== 1) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "A introdução foi alterada entretanto.",
    });
  }

  logger.info("managed_deals.introduction_declined", {
    introductionId,
    fromOrganizationId: introduction.fromOrganizationId,
    toOrganizationId: introduction.toOrganizationId,
    actorUserId: userId,
    status: nextStatus,
  });

  const record = await db.introduction.findUniqueOrThrow({
    where: { id: introductionId },
    select: introductionSelect,
  });
  const [contracts, blindProfiles, requesterListings] = await Promise.all([
    loadContracts(db, [record]),
    loadBlindProfiles([record], organizationId),
    loadRequesterListings(db, [record]),
  ]);

  return toIntroductionDto(
    record,
    organizationId,
    contracts,
    null,
    blindProfiles,
    requesterListings,
  );
}

/**
 * Cancela uma introdução já aceite (negócio em contacto). Qualquer das partes
 * o pode fazer antes de existir um report de negócio fechado. A activeKey é
 * limpa para permitir um novo pedido mais tarde.
 */
export async function cancelIntroduction(args: {
  db: Db;
  organizationId: string;
  userId: string;
  role: string;
  introductionId: string;
}): Promise<IntroductionDto> {
  const { db, organizationId, userId, role, introductionId } = args;
  await requireActiveContract(db, organizationId);
  assertCanWriteManagedDeals(role);

  const introduction = await db.introduction.findUnique({
    where: { id: introductionId },
    select: {
      id: true,
      fromOrganizationId: true,
      toOrganizationId: true,
      status: true,
      dealReport: { select: { id: true } },
    },
  });

  if (
    !introduction ||
    (introduction.fromOrganizationId !== organizationId &&
      introduction.toOrganizationId !== organizationId)
  ) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  if (introduction.status !== "ACCEPTED") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "A introdução já não está em contacto.",
    });
  }

  if (introduction.dealReport) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Um negócio já comunicado não pode ser cancelado.",
    });
  }

  try {
    assertIntroductionTransition(introduction.status, "CANCELLED");
  } catch (error) {
    transitionConflict(error);
  }

  const result = await db.introduction.updateMany({
    where: { id: introductionId, status: "ACCEPTED" },
    // contactRevealedAt mantém-se como registo histórico de que o contacto
    // chegou a existir; é o que permite avaliar o negócio depois do
    // cancelamento. A constraint da BD permite revelação em ACCEPTED e
    // CANCELLED.
    data: { status: "CANCELLED", activeKey: null },
  });

  if (result.count !== 1) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "A introdução foi alterada entretanto.",
    });
  }

  logger.info("managed_deals.introduction_cancelled", {
    introductionId,
    fromOrganizationId: introduction.fromOrganizationId,
    toOrganizationId: introduction.toOrganizationId,
    actorOrganizationId: organizationId,
    actorUserId: userId,
  });

  const record = await db.introduction.findUniqueOrThrow({
    where: { id: introductionId },
    select: introductionSelect,
  });
  const [contracts, blindProfiles, requesterListings] = await Promise.all([
    loadContracts(db, [record]),
    loadBlindProfiles([record], organizationId),
    loadRequesterListings(db, [record]),
  ]);

  return toIntroductionDto(
    record,
    organizationId,
    contracts,
    null,
    blindProfiles,
    requesterListings,
  );
}
