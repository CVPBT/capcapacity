import { TRPCError } from "@trpc/server";
import type {
  IntroductionStatus,
  Prisma,
  PrismaClient,
} from "@/generated/prisma/client";
import type { ProtectedContact } from "@/server/modules/contacts/parse";
import { assertCanWriteManagedDeals } from "@/server/modules/deals/access";
import { organizationContact } from "@/server/modules/deals/contacts";
import type { PublicOrganization } from "@/server/modules/deals/presenters";
import {
  assertIntroductionTransition,
  InvalidStateTransitionError,
} from "@/server/modules/deals/state";
import { logger } from "@/server/platform/logger";

type Db = PrismaClient;

const INTRODUCTION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_LIST_SIZE = 100;

const introductionSelect = {
  id: true,
  offerId: true,
  needId: true,
  fromOrganizationId: true,
  toOrganizationId: true,
  requestedByUserId: true,
  message: true,
  status: true,
  fromTermsAcceptedAt: true,
  toTermsAcceptedAt: true,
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
  offer: { id: string; title: string } | null;
  need: { id: string; title: string } | null;
  dealId: string | null;
  requestedByUserId: string;
  fromOrganization: PublicOrganization;
  toOrganization: PublicOrganization;
  counterpart: PublicOrganization;
  fromTermsAcceptedAt: Date | null;
  toTermsAcceptedAt: Date | null;
  contactRevealedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type IntroductionWithContact = IntroductionDto & {
  contact: ProtectedContact | null;
};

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

  return {
    id: record.id,
    direction: isFrom ? "outbox" : "inbox",
    status: effectiveStatus(record),
    message: record.message,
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
    contactRevealedAt: record.contactRevealedAt,
    expiresAt: record.expiresAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function termsRevealed(record: {
  status: IntroductionStatus;
  fromTermsAcceptedAt: Date | null;
  toTermsAcceptedAt: Date | null;
  contactRevealedAt: Date | null;
}): boolean {
  return (
    record.status === "ACCEPTED" &&
    Boolean(
      record.contactRevealedAt &&
        record.fromTermsAcceptedAt &&
        record.toTermsAcceptedAt,
    )
  );
}

async function contactForIntroduction(
  db: Db,
  record: IntroductionRecord,
  organizationId: string,
): Promise<ProtectedContact | null> {
  if (!termsRevealed(record)) {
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

export async function requestIntroduction(args: {
  db: Db;
  organizationId: string;
  userId: string;
  role: string;
  input: { offerId?: string; needId?: string; message?: string };
}): Promise<IntroductionDto> {
  const { db, organizationId, userId, role, input } = args;
  assertCanWriteManagedDeals(role);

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
        select: { id: true, title: true, organizationId: true, status: true },
      })
    : await db.need.findUnique({
        where: { id: input.needId },
        select: { id: true, title: true, organizationId: true, status: true },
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

  const now = new Date();
  const listingFilter = input.offerId
    ? { offerId: input.offerId }
    : { needId: input.needId };

  const duplicate = await db.introduction.findFirst({
    where: {
      fromOrganizationId: organizationId,
      toOrganizationId: listing.organizationId,
      ...listingFilter,
      status: { in: ["REQUESTED", "ACCEPTED"] },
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
        data: { status: "EXPIRED" },
      });
    } else {
      throw new TRPCError({
        code: "CONFLICT",
        message: "Já existe uma introdução ativa para esta publicação.",
      });
    }
  }

  const introduction = await db.introduction.create({
    data: {
      ...listingFilter,
      fromOrganizationId: organizationId,
      toOrganizationId: listing.organizationId,
      requestedByUserId: userId,
      message: input.message?.trim() || null,
      status: "REQUESTED",
      // Quem pede aceita os termos no momento do pedido (docs/22 §7.4).
      fromTermsAcceptedAt: now,
      expiresAt: new Date(now.getTime() + INTRODUCTION_TTL_MS),
    },
    select: introductionSelect,
  });

  logger.info("managed_deals.introduction_requested", {
    introductionId: introduction.id,
    fromOrganizationId: introduction.fromOrganizationId,
    toOrganizationId: introduction.toOrganizationId,
    listingKind: introduction.offerId ? "offer" : "need",
    listingId: introduction.offerId ?? introduction.needId,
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
}): Promise<IntroductionWithContact> {
  const { db, organizationId, userId, role, introductionId } = args;
  assertCanWriteManagedDeals(role);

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
      data: { status: "EXPIRED" },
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
        ...(isFrom ? { fromTermsAcceptedAt } : { toTermsAcceptedAt: now }),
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
    contactRevealed: termsRevealed(updated),
  });

  const contact = await contactForIntroduction(db, updated, organizationId);

  return {
    ...toIntroductionDto(updated, organizationId),
    contact,
  };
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

  try {
    assertIntroductionTransition(introduction.status, "DECLINED");
  } catch (error) {
    transitionConflict(error);
  }

  const result = await db.introduction.updateMany({
    where: { id: introductionId, status: "REQUESTED" },
    data: { status: "DECLINED" },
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
  });

  const record = await db.introduction.findUniqueOrThrow({
    where: { id: introductionId },
    select: introductionSelect,
  });

  return toIntroductionDto(record, organizationId);
}
