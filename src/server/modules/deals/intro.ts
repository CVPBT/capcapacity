import { TRPCError } from "@trpc/server";
import type {
  IntroductionStatus,
  Prisma,
  PrismaClient,
} from "@/generated/prisma/client";
import type { ProtectedContact } from "@/server/modules/contacts/parse";
import {
  assertCanWriteManagedDeals,
  assertManagedDealsEnabled,
} from "@/server/modules/deals/access";
import { isManagedDealsEnabled } from "@/server/modules/deals/config";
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
  assertManagedDealTermsAccepted,
  MANAGED_DEALS_TERMS_VERSION,
} from "@/server/modules/deals/terms";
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
  contactRevealedAt: true,
  expiresAt: true,
  createdAt: true,
  updatedAt: true,
  offer: { select: { id: true, title: true } },
  need: { select: { id: true, title: true } },
  deal: { select: { id: true } },
  fromOrganization: { select: { id: true, name: true, slug: true } },
  toOrganization: { select: { id: true, name: true, slug: true } },
} as const satisfies Prisma.IntroductionSelect;

type IntroductionRecord = Prisma.IntroductionGetPayload<{
  select: typeof introductionSelect;
}>;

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
  requestedByUserId: string;
  fromOrganization: PublicOrganization;
  toOrganization: PublicOrganization;
  counterpart: PublicOrganization;
  fromTermsAcceptedAt: Date | null;
  toTermsAcceptedAt: Date | null;
  fromTermsVersion: string | null;
  toTermsVersion: string | null;
  contactRevealedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type IntroductionWithContact = IntroductionDto & {
  contact: ProtectedContact | null;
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

function toIntroductionDto(
  record: IntroductionRecord,
  organizationId: string,
): IntroductionDto {
  const isFrom = record.fromOrganizationId === organizationId;
  const counterpart = isFrom ? record.toOrganization : record.fromOrganization;
  const status = effectiveStatus(record);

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
    requestedByUserId: record.requestedByUserId,
    fromOrganization: record.fromOrganization,
    toOrganization: record.toOrganization,
    counterpart,
    fromTermsAcceptedAt: record.fromTermsAcceptedAt,
    toTermsAcceptedAt: record.toTermsAcceptedAt,
    fromTermsVersion: record.fromTermsVersion,
    toTermsVersion: record.toTermsVersion,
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
): Promise<ProtectedContact | null> {
  if (!isManagedDealsEnabled() || !canRevealContact(record)) {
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
// alvo, usando a mesma pontuação do matching. O cliente não escolhe a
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
}): Promise<string> {
  const { db, organizationId, target } = args;

  if (target.definitions.length === 0) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "A categoria da publicação não tem critérios de correspondência definidos.",
    });
  }

  const ownListings =
    target.kind === "offer"
      ? await db.need.findMany({
          where: {
            organizationId,
            status: "ACTIVE",
            categoryId: target.categoryId,
          },
          select: { id: true, attributes: true },
        })
      : await db.offer.findMany({
          where: {
            organizationId,
            status: "ACTIVE",
            categoryId: target.categoryId,
          },
          select: { id: true, attributes: true },
        });

  let best: { id: string; ranking: number } | null = null;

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
      best = { id: own.id, ranking: score.rankingScore };
    }
  }

  if (!best) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Não existe uma publicação ativa da tua empresa que corresponda a esta publicação.",
    });
  }

  return best.id;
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
    acceptTerms: true;
    termsVersion: string;
  };
}): Promise<IntroductionDto> {
  const { db, organizationId, userId, role, input } = args;
  assertManagedDealsEnabled();
  assertCanWriteManagedDeals(role);
  assertManagedDealTermsAccepted(input);

  const wantsOffer = Boolean(input.offerId);
  const wantsNeed = Boolean(input.needId);

  if (wantsOffer === wantsNeed) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Indica exatamente uma oferta ou uma necessidade.",
    });
  }

  const listing = input.offerId
    ? await db.offer.findUnique({
        where: { id: input.offerId },
        select: {
          id: true,
          organizationId: true,
          status: true,
          categoryId: true,
          attributes: true,
          ...listingCategorySelect,
        },
      })
    : await db.need.findUnique({
        where: { id: input.needId },
        select: {
          id: true,
          organizationId: true,
          status: true,
          categoryId: true,
          attributes: true,
          ...listingCategorySelect,
        },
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

  const requesterListingId = await findRequesterListingMatch({
    db,
    organizationId,
    target: {
      kind: input.offerId ? "offer" : "need",
      categoryId: listing.categoryId,
      attributes: listing.attributes,
      definitions: listing.category.attributeDefinitions as ScoringDefinition[],
    },
  });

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
        fromTermsAcceptedAt: now,
        fromTermsVersion: MANAGED_DEALS_TERMS_VERSION,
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
    termsVersion: MANAGED_DEALS_TERMS_VERSION,
  });

  return toIntroductionDto(introduction, organizationId);
}

export async function listIntroductions(args: {
  db: Db;
  organizationId: string;
  direction: "inbox" | "outbox" | "all";
  status?: IntroductionStatus;
}): Promise<IntroductionDto[]> {
  const { db, organizationId, direction, status } = args;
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

  return records.map((record) => toIntroductionDto(record, organizationId));
}

export async function getIntroduction(args: {
  db: Db;
  organizationId: string;
  introductionId: string;
}): Promise<IntroductionWithContact> {
  const { db, organizationId, introductionId } = args;

  const record = await db.introduction.findFirst({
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

  const contact = await contactForIntroduction(db, record, organizationId);

  return {
    ...toIntroductionDto(record, organizationId),
    contact,
  };
}

export async function acceptIntroduction(args: {
  db: Db;
  organizationId: string;
  userId: string;
  role: string;
  introductionId: string;
  acceptTerms: true;
  termsVersion: string;
}): Promise<IntroductionDto> {
  const {
    db,
    organizationId,
    userId,
    role,
    introductionId,
    acceptTerms,
    termsVersion,
  } = args;
  assertCanWriteManagedDeals(role);
  assertManagedDealTermsAccepted({ acceptTerms, termsVersion });

  const introduction = await db.introduction.findUnique({
    where: { id: introductionId },
    select: {
      id: true,
      fromOrganizationId: true,
      toOrganizationId: true,
      status: true,
      fromTermsAcceptedAt: true,
      toTermsAcceptedAt: true,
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

  const isFrom = introduction.fromOrganizationId === organizationId;
  // Cada parte aceita os seus próprios termos. O pedido já regista a
  // aceitação de quem pede; a organização destinatária aceita aqui.
  const fromTermsAcceptedAt = isFrom
    ? (introduction.fromTermsAcceptedAt ?? now)
    : introduction.fromTermsAcceptedAt;
  const toTermsAcceptedAt = isFrom ? introduction.toTermsAcceptedAt : now;
  const bothAccepted = Boolean(fromTermsAcceptedAt && toTermsAcceptedAt);
  const nextStatus: IntroductionStatus = bothAccepted
    ? "ACCEPTED"
    : "REQUESTED";

  if (nextStatus !== introduction.status) {
    try {
      assertIntroductionTransition(introduction.status, nextStatus);
    } catch (error) {
      transitionConflict(error);
    }
  }

  const updated = await db.$transaction(async (tx) => {
    const result = await tx.introduction.updateMany({
      where: {
        id: introductionId,
        status: "REQUESTED",
        expiresAt: { gt: now },
      },
      data: {
        status: nextStatus,
        ...(isFrom
          ? {
              fromTermsAcceptedAt,
              fromTermsVersion: MANAGED_DEALS_TERMS_VERSION,
            }
          : {
              toTermsAcceptedAt: now,
              toTermsVersion: MANAGED_DEALS_TERMS_VERSION,
            }),
        contactRevealedAt: bothAccepted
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

  logger.info("managed_deals.introduction_terms_accepted", {
    introductionId: updated.id,
    fromOrganizationId: updated.fromOrganizationId,
    toOrganizationId: updated.toOrganizationId,
    actorUserId: userId,
    status: nextStatus,
    termsVersion: MANAGED_DEALS_TERMS_VERSION,
    contactRevealed: canRevealContact(updated),
  });

  return toIntroductionDto(updated, organizationId);
}

export async function declineIntroduction(args: {
  db: Db;
  organizationId: string;
  userId: string;
  role: string;
  introductionId: string;
}): Promise<IntroductionDto> {
  const { db, organizationId, userId, role, introductionId } = args;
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

  return toIntroductionDto(record, organizationId);
}
