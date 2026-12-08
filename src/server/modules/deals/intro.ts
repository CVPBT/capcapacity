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
  type CompanyFeedbackSummary,
  getCompanyFeedbackSummaries,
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
  offer: { select: { id: true, title: true } },
  need: { select: { id: true, title: true } },
  deal: { select: { id: true } },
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
 * Reputação pública de uma empresa sem qualquer identificador. Reutiliza a
 * forma de `CompanyFeedbackSummary`, mas remove `organizationId`: o perfil
 * cego nunca pode conter o id da organização de origem.
 */
export type BlindCompanyReputation = Omit<
  CompanyFeedbackSummary,
  "organizationId"
>;

/**
 * Perfil mínimo de uma empresa que ainda não foi apresentada. Só inclui
 * atributos que não identificam a empresa: setor, dimensão, país (nunca a
 * localização exata), certificações, antiguidade e reputação agregada.
 */
export type BlindCompanyProfile = {
  sector: string | null;
  companySize: string | null;
  /** ISO 3166-1 alpha-2 code; null when the company has not set one. */
  country: string | null;
  certifications: string[];
  memberSince: Date;
  acceptedContactsCount: number;
  reputation: BlindCompanyReputation;
};

export type IntroductionDto = {
  id: string;
  direction: "inbox" | "outbox";
  status: IntroductionStatus;
  message: string | null;
  /** Verdadeiro quando existe mensagem mas ainda não pode ser mostrada. */
  messageHidden: boolean;
  offer: { id: string; title: string } | null;
  need: { id: string; title: string } | null;
  dealId: string | null;
  /** True when the viewer's organization already reviewed this contact. */
  viewerFeedbackSubmitted: boolean;
  requestedByUserId: string | null;
  fromOrganization: PublicOrganization;
  toOrganization: PublicOrganization;
  counterpart: PublicOrganization;
  /**
   * Perfil cego da contraparte. Só existe em pedidos recebidos ainda não
   * aceites; em pedidos enviados e introduções aceites ambas as identidades
   * são reais.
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
  reason: "OWN_LISTING" | "NO_ACTIVE_LISTING" | null;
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

const BLIND_SECTORS = new Set(["cnc", "storage", "equipment", "other"]);

// Os valores atuais do formulário são intervalos ("11-50"), mas o perfil cego
// expõe a chave estável que a UI traduz com `Company.size*`.
const COMPANY_SIZE_ALIASES = new Map<string, string>([
  ["micro", "micro"],
  ["small", "small"],
  ["medium", "medium"],
  ["large", "large"],
  ["enterprise", "enterprise"],
  ["1-10", "micro"],
  ["11-50", "small"],
  ["51-200", "medium"],
  ["201-500", "large"],
  ["500+", "enterprise"],
]);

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

function normalizeSector(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const sector = value.trim().toLowerCase();
  return BLIND_SECTORS.has(sector) ? sector : null;
}

function normalizeCompanySize(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const size = value
    .trim()
    .toLowerCase()
    .replace(/[\u2013\u2014]/g, "-");
  return COMPANY_SIZE_ALIASES.get(size) ?? null;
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

function emptyBlindReputation(): BlindCompanyReputation {
  return {
    count: 0,
    published: false,
    averageOverall: null,
    dimensions: {
      communication: null,
      quality: null,
      timeliness: null,
    },
  };
}

function toBlindReputation(
  summary: CompanyFeedbackSummary,
): BlindCompanyReputation {
  // Projeção explícita: nunca espalhar o agregado, para que campos futuros
  // (incluindo identificadores) não passem para o perfil cego.
  return {
    count: summary.count,
    published: summary.published,
    averageOverall: summary.averageOverall,
    dimensions: {
      communication: summary.dimensions.communication,
      quality: summary.dimensions.quality,
      timeliness: summary.dimensions.timeliness,
    },
  };
}

/**
 * Constrói os perfis cegos em lote: uma query por lado para contar contactos
 * aceites e uma agregação de reputação para todas as organizações. A lista de
 * introduções nunca faz N+1 por cartão.
 */
async function buildBlindProfiles(
  db: Db,
  organizations: IntroductionOrganizationRecord[],
): Promise<Map<string, BlindCompanyProfile>> {
  const uniqueOrganizations = new Map<string, IntroductionOrganizationRecord>(
    organizations.map((organization) => [organization.id, organization]),
  );
  const ids = [...uniqueOrganizations.keys()];
  const profiles = new Map<string, BlindCompanyProfile>();

  if (ids.length === 0) {
    return profiles;
  }

  const [fromCounts, toCounts, feedbackSummaries] = await Promise.all([
    db.introduction.groupBy({
      by: ["fromOrganizationId"],
      where: { status: "ACCEPTED", fromOrganizationId: { in: ids } },
      _count: { _all: true },
    }),
    db.introduction.groupBy({
      by: ["toOrganizationId"],
      where: { status: "ACCEPTED", toOrganizationId: { in: ids } },
      _count: { _all: true },
    }),
    getCompanyFeedbackSummaries(db, ids),
  ]);
  const acceptedContacts = new Map<string, number>(ids.map((id) => [id, 0]));

  for (const row of fromCounts) {
    acceptedContacts.set(
      row.fromOrganizationId,
      (acceptedContacts.get(row.fromOrganizationId) ?? 0) + row._count._all,
    );
  }

  for (const row of toCounts) {
    acceptedContacts.set(
      row.toOrganizationId,
      (acceptedContacts.get(row.toOrganizationId) ?? 0) + row._count._all,
    );
  }

  for (const organization of uniqueOrganizations.values()) {
    const metadata = parseOrganizationMetadata(organization.metadata);
    const feedback = feedbackSummaries.get(organization.id);

    profiles.set(organization.id, {
      sector: normalizeSector(metadata.sector),
      companySize: normalizeCompanySize(metadata.companySize),
      certifications: normalizeCertifications(metadata.certifications),
      country: normalizeCountry(metadata.country),
      memberSince: organization.createdAt,
      acceptedContactsCount: acceptedContacts.get(organization.id) ?? 0,
      reputation: feedback
        ? toBlindReputation(feedback)
        : emptyBlindReputation(),
    });
  }

  return profiles;
}

function isBlindIntroduction(
  record: IntroductionRecord,
  organizationId: string,
): boolean {
  return (
    record.fromOrganizationId !== organizationId &&
    effectiveStatus(record) !== "ACCEPTED"
  );
}

function loadBlindProfiles(
  db: Db,
  records: IntroductionRecord[],
  organizationId: string,
): Promise<Map<string, BlindCompanyProfile>> {
  return buildBlindProfiles(
    db,
    records
      .filter((record) => isBlindIntroduction(record, organizationId))
      .map((record) => record.fromOrganization),
  );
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

function toIntroductionDto(
  record: IntroductionRecord,
  organizationId: string,
  contracts: Map<string, ActiveContractSummary>,
  feedbackState: Map<string, IntroductionFeedbackState> | null = null,
  blindProfiles: Map<string, BlindCompanyProfile> = new Map(),
): IntroductionDto {
  const isFrom = record.fromOrganizationId === organizationId;
  const status = effectiveStatus(record);
  // Pedidos recebidos ainda não aceites nunca expõem o remetente. Pedidos
  // enviados e contactos aceites mostram as duas identidades reais.
  const isBlind = isBlindIntroduction(record, organizationId);
  const fromOrganization = isBlind
    ? redactedOrganization()
    : toPublicOrganization(record.fromOrganization);
  const toOrganization = toPublicOrganization(record.toOrganization);
  const counterpart = isFrom ? toOrganization : fromOrganization;
  const viewerFeedbackSubmitted =
    status === "ACCEPTED" &&
    (feedbackState?.get(record.id)?.viewerSubmitted ?? false);

  return {
    id: record.id,
    direction: isFrom ? "outbox" : "inbox",
    status,
    // A mensagem só é revelada depois da aceitação. Antes disso, nem o
    // destinatário nem o requerente a recebem no payload.
    message: status === "ACCEPTED" ? record.message : null,
    messageHidden: Boolean(record.message) && status !== "ACCEPTED",
    offer: record.offer
      ? { id: record.offer.id, title: record.offer.title }
      : null,
    need: record.need ? { id: record.need.id, title: record.need.title } : null,
    dealId: record.deal?.id ?? null,
    viewerFeedbackSubmitted,
    requestedByUserId: isBlind ? null : record.requestedByUserId,
    fromOrganization,
    toOrganization,
    counterpart,
    counterpartBlind: isBlind
      ? (blindProfiles.get(record.fromOrganizationId) ?? null)
      : null,
    fromTermsAcceptedAt: record.fromTermsAcceptedAt,
    toTermsAcceptedAt: record.toTermsAcceptedAt,
    fromTermsVersion: record.fromTermsVersion,
    toTermsVersion: record.toTermsVersion,
    termsAcknowledgedAt: record.termsAcknowledgedAt,
    termsAcknowledgedByUserId: isBlind
      ? null
      : record.termsAcknowledgedByUserId,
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

// Valida que o requerente tem uma listagem ativa que corresponde à listagem
// alvo, usando a mesma pontuação do matching. Quando não existe uma
// correspondência pontuada (ou a categoria não tem critérios), usa a
// listagem ativa mais recente do tipo oposto. O cliente não escolhe a
// organização nem o par: só indica a listagem alvo.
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
      message: "Indica exatamente uma oferta ou uma necessidade.",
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

  if (!requesterListing) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "NO_ACTIVE_LISTING",
    });
  }

  const requesterListingId = requesterListing.id;

  const rate = checkRateLimit(
    `managed-deals:intro:${organizationId}:${listing.organizationId}`,
    REQUEST_RATE_LIMIT,
    REQUEST_RATE_WINDOW_MS,
  );

  if (!rate.ok) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message:
        "Demasiados pedidos de introdução para esta empresa. Tenta novamente mais tarde.",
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

  const contracts = await loadContracts(db, [introduction]);

  return toIntroductionDto(introduction, organizationId, contracts);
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
      message: "Indica exatamente uma oferta ou uma necessidade.",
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
    canRequest: Boolean(ownListing),
    ownListing,
    reason: ownListing ? null : "NO_ACTIVE_LISTING",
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
  const [contracts, feedbackState, blindProfiles] = await Promise.all([
    loadContracts(db, records),
    getIntroductionFeedbackState(
      db,
      organizationId,
      records.map((record) => record.id),
    ),
    loadBlindProfiles(db, records, organizationId),
  ]);

  return records.map((record) =>
    toIntroductionDto(
      record,
      organizationId,
      contracts,
      feedbackState,
      blindProfiles,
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
    loadBlindProfiles(db, [record], organizationId),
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

  return {
    ...toIntroductionDto(
      record,
      organizationId,
      contracts,
      feedbackState,
      blindProfiles,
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

  return toIntroductionDto(updated, organizationId, contracts);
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
  const [contracts, blindProfiles] = await Promise.all([
    loadContracts(db, [record]),
    loadBlindProfiles(db, [record], organizationId),
  ]);

  return toIntroductionDto(
    record,
    organizationId,
    contracts,
    null,
    blindProfiles,
  );
}
