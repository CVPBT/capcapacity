import { TRPCError } from "@trpc/server";
import {
  type DealStatus,
  type MilestoneStatus,
  Prisma,
  type PrismaClient,
  type ReviewRole,
} from "@/generated/prisma/client";
import type { ProtectedContact } from "@/server/modules/contacts/parse";
import {
  assertCanWriteManagedDeals,
  assertManagedDealsEnabled,
  type DealPartyRole,
  dealRoleForOrganization,
} from "@/server/modules/deals/access";
import {
  COMMISSION_CURRENCY,
  CommissionError,
  calculateCommission,
} from "@/server/modules/deals/commission";
import { isManagedDealsEnabled } from "@/server/modules/deals/config";
import {
  canRevealContact,
  organizationContact,
} from "@/server/modules/deals/contacts";
import { isUniqueConstraintError } from "@/server/modules/deals/errors";
import { appendDealEvent } from "@/server/modules/deals/events";
import {
  type DealEventDto,
  money,
  type PublicOrganization,
  rate as rateString,
} from "@/server/modules/deals/presenters";
import {
  assertDealTransition,
  assertMilestoneTransition,
  InvalidStateTransitionError,
} from "@/server/modules/deals/state";
import {
  assertManagedDealTermsAccepted,
  MANAGED_DEALS_TERMS_VERSION,
} from "@/server/modules/deals/terms";

type Db = PrismaClient;

const MAX_DEAL_AMOUNT = new Prisma.Decimal("999999999999.99");
const MAX_LIST_SIZE = 100;
const DEFAULT_MILESTONE_TITLE = "Pagamento integral";

const publicOrganizationSelect = {
  select: { id: true, name: true, slug: true },
} as const;

const dealSummaryInclude = {
  buyerOrganization: publicOrganizationSelect,
  supplierOrganization: publicOrganizationSelect,
  milestones: { select: { status: true } },
} as const satisfies Prisma.DealInclude;

const dealDetailInclude = {
  buyerOrganization: publicOrganizationSelect,
  supplierOrganization: publicOrganizationSelect,
  introduction: {
    select: {
      id: true,
      fromOrganizationId: true,
      toOrganizationId: true,
      status: true,
      fromTermsAcceptedAt: true,
      toTermsAcceptedAt: true,
      contactRevealedAt: true,
    },
  },
  milestones: {
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  },
  events: { orderBy: { createdAt: "asc" } },
  reviews: { orderBy: { publishedAt: "asc" } },
  commissionInvoices: { orderBy: { createdAt: "asc" } },
} as const satisfies Prisma.DealInclude;

type DealDetailRecord = Prisma.DealGetPayload<{
  include: typeof dealDetailInclude;
}>;

type DealSummaryInput = {
  id: string;
  introductionId: string;
  title: string;
  status: DealStatus;
  currency: string;
  amount: Prisma.Decimal;
  commissionRate: Prisma.Decimal;
  commissionAmount: Prisma.Decimal;
  buyerOrganizationId: string;
  supplierOrganizationId: string;
  buyerOrganization: PublicOrganization;
  supplierOrganization: PublicOrganization;
  milestones: Array<{ status: MilestoneStatus }>;
  termsVersion: string | null;
  buyerTermsAcceptedAt: Date | null;
  supplierTermsAcceptedAt: Date | null;
  termsAcceptedAt: Date | null;
  acceptedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type MilestoneDto = {
  id: string;
  dealId: string;
  title: string;
  amount: string;
  dueDate: Date | null;
  acceptanceCriteria: string | null;
  status: MilestoneStatus;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
};

export type CommissionInvoiceDto = {
  id: string;
  dealId: string;
  number: string;
  amount: string;
  currency: string;
  status: string;
  issuedAt: Date | null;
  paidAt: Date | null;
  createdAt: Date;
};

export type ReviewSummaryDto = {
  id: string;
  dealId: string;
  authorOrganizationId: string;
  subjectOrganizationId: string;
  role: ReviewRole;
  rating: number;
  comment: string | null;
  reply: string | null;
  publishedAt: Date;
};

export type DealSummaryDto = {
  id: string;
  introductionId: string;
  title: string;
  status: DealStatus;
  currency: string;
  amount: string;
  commissionRate: string;
  commissionAmount: string;
  buyerOrganizationId: string;
  supplierOrganizationId: string;
  buyerOrganization: PublicOrganization;
  supplierOrganization: PublicOrganization;
  myRole: DealPartyRole | null;
  viewerRole: DealPartyRole | null;
  milestoneCount: number;
  milestonesByStatus: Record<MilestoneStatus, number>;
  termsVersion: string | null;
  buyerTermsAcceptedAt: Date | null;
  supplierTermsAcceptedAt: Date | null;
  termsAcceptedAt: Date | null;
  acceptedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type DealDetailDto = DealSummaryDto & {
  scope: string | null;
  milestones: MilestoneDto[];
  events: DealEventDto[];
  reviews: ReviewSummaryDto[];
  commissionInvoices: CommissionInvoiceDto[];
  counterpartOrganization: PublicOrganization | null;
  contact: ProtectedContact | null;
};

export type CreateDealInput = {
  introductionId: string;
  title: string;
  scope?: string;
  amount: string | number;
  currency: string;
  acceptTerms: true;
  termsVersion: string;
  milestones?: Array<{
    title: string;
    amount: string | number;
    dueDate?: Date;
    acceptanceCriteria?: string;
  }>;
};

function parseMoney(
  value: string | number,
  label: string,
  max: Prisma.Decimal,
): Prisma.Decimal {
  let decimal: Prisma.Decimal;

  try {
    decimal = new Prisma.Decimal(value);
  } catch {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `${label} inválido.`,
    });
  }

  if (!decimal.isFinite() || decimal.isZero() || decimal.isNegative()) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `${label} tem de ser positivo.`,
    });
  }

  if (decimal.decimalPlaces() > 2) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `${label} só pode ter duas casas decimais.`,
    });
  }

  if (decimal.greaterThan(max)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `${label} excede o máximo permitido.`,
    });
  }

  return decimal.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

function stateConflict(error: unknown): never {
  if (error instanceof InvalidStateTransitionError) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Transição de estado inválida.",
      cause: error,
    });
  }

  throw error;
}

function milestoneCounts(
  milestones: Array<{ status: MilestoneStatus }>,
): Record<MilestoneStatus, number> {
  const counts: Record<MilestoneStatus, number> = {
    PENDING: 0,
    FUNDED: 0,
    SUBMITTED: 0,
    ACCEPTED: 0,
    RELEASED: 0,
    DISPUTED: 0,
  };

  for (const milestone of milestones) {
    counts[milestone.status] += 1;
  }

  return counts;
}

function toMilestoneDto(milestone: {
  id: string;
  dealId: string;
  title: string;
  amount: Prisma.Decimal;
  dueDate: Date | null;
  acceptanceCriteria: string | null;
  status: MilestoneStatus;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}): MilestoneDto {
  return {
    id: milestone.id,
    dealId: milestone.dealId,
    title: milestone.title,
    amount: money(milestone.amount),
    dueDate: milestone.dueDate,
    acceptanceCriteria: milestone.acceptanceCriteria,
    status: milestone.status,
    sortOrder: milestone.sortOrder,
    createdAt: milestone.createdAt,
    updatedAt: milestone.updatedAt,
  };
}

function toCommissionInvoiceDto(invoice: {
  id: string;
  dealId: string;
  number: string;
  amount: Prisma.Decimal;
  currency: string;
  status: string;
  issuedAt: Date | null;
  paidAt: Date | null;
  createdAt: Date;
}): CommissionInvoiceDto {
  return {
    id: invoice.id,
    dealId: invoice.dealId,
    number: invoice.number,
    amount: money(invoice.amount),
    currency: invoice.currency,
    status: invoice.status,
    issuedAt: invoice.issuedAt,
    paidAt: invoice.paidAt,
    createdAt: invoice.createdAt,
  };
}

function toReviewSummaryDto(review: {
  id: string;
  dealId: string;
  authorOrganizationId: string;
  subjectOrganizationId: string;
  role: ReviewRole;
  rating: number;
  comment: string | null;
  reply: string | null;
  publishedAt: Date;
}): ReviewSummaryDto {
  return {
    id: review.id,
    dealId: review.dealId,
    authorOrganizationId: review.authorOrganizationId,
    subjectOrganizationId: review.subjectOrganizationId,
    role: review.role,
    rating: review.rating,
    comment: review.comment,
    reply: review.reply,
    publishedAt: review.publishedAt,
  };
}

function toSummary(
  record: DealSummaryInput,
  organizationId: string | null,
): DealSummaryDto {
  const myRole = organizationId
    ? dealRoleForOrganization(record, organizationId)
    : null;

  return {
    id: record.id,
    introductionId: record.introductionId,
    title: record.title,
    status: record.status,
    currency: record.currency,
    amount: money(record.amount),
    commissionRate: rateString(record.commissionRate),
    commissionAmount: money(record.commissionAmount),
    buyerOrganizationId: record.buyerOrganizationId,
    supplierOrganizationId: record.supplierOrganizationId,
    buyerOrganization: record.buyerOrganization,
    supplierOrganization: record.supplierOrganization,
    myRole,
    viewerRole: myRole,
    milestoneCount: record.milestones.length,
    milestonesByStatus: milestoneCounts(record.milestones),
    termsVersion: record.termsVersion,
    buyerTermsAcceptedAt: record.buyerTermsAcceptedAt,
    supplierTermsAcceptedAt: record.supplierTermsAcceptedAt,
    termsAcceptedAt: record.termsAcceptedAt,
    acceptedAt: record.acceptedAt,
    completedAt: record.completedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function counterpartOf(
  record: {
    buyerOrganization: PublicOrganization;
    supplierOrganization: PublicOrganization;
  },
  role: DealPartyRole,
): PublicOrganization {
  return role === "buyer"
    ? record.supplierOrganization
    : record.buyerOrganization;
}

async function toDetail(
  db: Db,
  record: DealDetailRecord,
  organizationId: string | null,
): Promise<DealDetailDto> {
  const summary = toSummary(record, organizationId);
  const myRole = summary.myRole;

  let contact: ProtectedContact | null = null;

  if (organizationId && myRole) {
    if (isManagedDealsEnabled() && canRevealContact(record.introduction)) {
      const counterpart = counterpartOf(record, myRole);
      const organization = await db.organization.findUnique({
        where: { id: counterpart.id },
        select: { metadata: true },
      });
      contact = organizationContact(organization?.metadata ?? null);
    }
  }

  return {
    ...summary,
    scope: record.scope,
    milestones: record.milestones.map(toMilestoneDto),
    events: record.events.map((event) => ({
      id: event.id,
      type: event.type,
      actorUserId: event.actorUserId,
      actorOrganizationId: event.actorOrganizationId,
      payload: event.payload,
      createdAt: event.createdAt,
    })),
    reviews: record.reviews.map(toReviewSummaryDto),
    commissionInvoices: record.commissionInvoices.map(toCommissionInvoiceDto),
    counterpartOrganization:
      organizationId && myRole ? counterpartOf(record, myRole) : null,
    contact,
  };
}

async function loadDealDetail(
  db: Db,
  dealId: string,
  organizationId: string | null,
): Promise<DealDetailRecord | null> {
  const where: Prisma.DealWhereInput = { id: dealId };

  if (organizationId) {
    where.OR = [
      { buyerOrganizationId: organizationId },
      { supplierOrganizationId: organizationId },
    ];
  }

  return db.deal.findFirst({ where, include: dealDetailInclude });
}

export async function getDeal(args: {
  db: Db;
  organizationId: string;
  dealId: string;
}): Promise<DealDetailDto> {
  const record = await loadDealDetail(
    args.db,
    args.dealId,
    args.organizationId,
  );

  if (!record) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  return toDetail(args.db, record, args.organizationId);
}

export async function getDealForAdmin(args: {
  db: Db;
  dealId: string;
}): Promise<DealDetailDto> {
  const record = await loadDealDetail(args.db, args.dealId, null);

  if (!record) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  return toDetail(args.db, record, null);
}

export async function listDeals(args: {
  db: Db;
  organizationId: string;
  role: "all" | "buyer" | "supplier";
  status?: DealStatus;
}): Promise<DealSummaryDto[]> {
  const { db, organizationId, role, status } = args;

  const roleFilter =
    role === "buyer"
      ? { buyerOrganizationId: organizationId }
      : role === "supplier"
        ? { supplierOrganizationId: organizationId }
        : {
            OR: [
              { buyerOrganizationId: organizationId },
              { supplierOrganizationId: organizationId },
            ],
          };

  const records = await db.deal.findMany({
    where: { ...roleFilter, ...(status ? { status } : {}) },
    include: dealSummaryInclude,
    orderBy: { createdAt: "desc" },
    take: MAX_LIST_SIZE,
  });

  return records.map((record) => toSummary(record, organizationId));
}

export async function createDeal(args: {
  db: Db;
  organizationId: string;
  userId: string;
  role: string;
  input: CreateDealInput;
}): Promise<DealDetailDto> {
  const { db, organizationId, userId, role, input } = args;
  assertManagedDealsEnabled();
  assertCanWriteManagedDeals(role);
  assertManagedDealTermsAccepted(input);

  if (input.title.trim().length < 3) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "O título do negócio é demasiado curto.",
    });
  }

  const introduction = await db.introduction.findUnique({
    where: { id: input.introductionId },
    select: {
      id: true,
      offerId: true,
      needId: true,
      fromOrganizationId: true,
      toOrganizationId: true,
      status: true,
      fromTermsAcceptedAt: true,
      toTermsAcceptedAt: true,
      contactRevealedAt: true,
      offer: { select: { organizationId: true } },
      need: { select: { organizationId: true } },
      deal: { select: { id: true } },
    },
  });

  if (
    !introduction ||
    (introduction.fromOrganizationId !== organizationId &&
      introduction.toOrganizationId !== organizationId)
  ) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  if (introduction.deal) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Esta introdução já tem um negócio associado.",
    });
  }

  if (
    introduction.status !== "ACCEPTED" ||
    !introduction.fromTermsAcceptedAt ||
    !introduction.toTermsAcceptedAt ||
    !introduction.contactRevealedAt
  ) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "A introdução ainda não foi aceite pelas duas partes.",
    });
  }

  let buyerOrganizationId: string;
  let supplierOrganizationId: string;

  if (introduction.offerId) {
    if (introduction.offer?.organizationId !== introduction.toOrganizationId) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Introdução inválida.",
      });
    }

    buyerOrganizationId = introduction.fromOrganizationId;
    supplierOrganizationId = introduction.toOrganizationId;
  } else if (introduction.needId) {
    if (introduction.need?.organizationId !== introduction.toOrganizationId) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Introdução inválida.",
      });
    }

    buyerOrganizationId = introduction.toOrganizationId;
    supplierOrganizationId = introduction.fromOrganizationId;
  } else {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Introdução sem publicação associada.",
    });
  }

  const currency = input.currency.trim().toUpperCase();

  if (currency !== COMMISSION_CURRENCY) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Nesta fase apenas ${COMMISSION_CURRENCY} é suportado.`,
    });
  }

  const amount = parseMoney(input.amount, "Valor do negócio", MAX_DEAL_AMOUNT);

  let commission: ReturnType<typeof calculateCommission>;

  try {
    commission = calculateCommission({ amount });
  } catch (error) {
    if (error instanceof CommissionError) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: error.message,
        cause: error,
      });
    }

    throw error;
  }

  const milestoneInputs =
    input.milestones && input.milestones.length > 0
      ? input.milestones
      : [{ title: DEFAULT_MILESTONE_TITLE, amount: amount.toString() }];

  const milestones = milestoneInputs.map((milestone, index) => {
    const title = milestone.title.trim();

    if (!title) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Cada milestone tem de ter um título.",
      });
    }

    return {
      title,
      amount: parseMoney(
        milestone.amount,
        `Valor do milestone "${title}"`,
        MAX_DEAL_AMOUNT,
      ),
      dueDate: milestone.dueDate ?? null,
      acceptanceCriteria: milestone.acceptanceCriteria?.trim() || null,
      sortOrder: index,
    };
  });

  const milestoneTotal = milestones.reduce(
    (total, milestone) => total.plus(milestone.amount),
    new Prisma.Decimal(0),
  );

  if (!milestoneTotal.equals(amount)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "A soma dos milestones tem de ser igual ao valor total do negócio.",
    });
  }

  const creatorRole = dealRoleForOrganization(
    { buyerOrganizationId, supplierOrganizationId },
    organizationId,
  );

  if (!creatorRole) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  const now = new Date();
  const contactRevealedAt = introduction.contactRevealedAt;

  let dealId: string;

  try {
    const deal = await db.$transaction(async (tx) => {
      const created = await tx.deal.create({
        data: {
          introductionId: introduction.id,
          buyerOrganizationId,
          supplierOrganizationId,
          title: input.title.trim(),
          scope: input.scope?.trim() || null,
          currency,
          amount,
          commissionRate: commission.rate,
          commissionAmount: commission.amount,
          status: "DRAFT",
          termsVersion: MANAGED_DEALS_TERMS_VERSION,
          buyerTermsAcceptedAt: creatorRole === "buyer" ? now : null,
          supplierTermsAcceptedAt: creatorRole === "supplier" ? now : null,
          milestones: {
            create: milestones,
          },
        },
        select: { id: true },
      });

      await appendDealEvent(tx, {
        dealId: created.id,
        type: "DEAL_CREATED",
        actorUserId: userId,
        actorOrganizationId: organizationId,
        payload: {
          amount: amount.toFixed(2),
          currency,
          commissionRate: commission.rate.toFixed(4),
          commissionAmount: commission.amount.toFixed(2),
          milestoneCount: milestones.length,
          creatorParty: creatorRole,
          creatorTermsAcceptedAt: now.toISOString(),
          termsVersion: MANAGED_DEALS_TERMS_VERSION,
        },
      });

      // A introdução já tinha revelado o contacto; o evento fica no trilho do
      // negócio para que a auditoria seja autocontida.
      await appendDealEvent(tx, {
        dealId: created.id,
        type: "CONTACT_REVEALED",
        actorUserId: userId,
        actorOrganizationId: organizationId,
        payload: {
          contactRevealedAt: contactRevealedAt.toISOString(),
          introductionId: introduction.id,
        },
      });

      return created;
    });

    dealId = deal.id;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "Esta introdução já tem um negócio associado.",
      });
    }

    throw error;
  }

  return getDeal({ db, organizationId, dealId });
}

export async function acceptDealTerms(args: {
  db: Db;
  organizationId: string;
  userId: string;
  role: string;
  input: { dealId: string; acceptTerms: true; termsVersion: string };
}): Promise<DealDetailDto> {
  const { db, organizationId, userId, role, input } = args;
  assertCanWriteManagedDeals(role);
  assertManagedDealTermsAccepted(input);

  const deal = await db.deal.findUnique({
    where: { id: input.dealId },
    select: {
      id: true,
      status: true,
      buyerOrganizationId: true,
      supplierOrganizationId: true,
      termsVersion: true,
      buyerTermsAcceptedAt: true,
      supplierTermsAcceptedAt: true,
      termsAcceptedAt: true,
    },
  });

  if (!deal) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  const partyRole = dealRoleForOrganization(deal, organizationId);

  if (!partyRole) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  if (deal.status === "TERMS_ACCEPTED") {
    return getDeal({ db, organizationId, dealId: deal.id });
  }

  if (deal.status !== "DRAFT") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "O negócio já não está em negociação de termos.",
    });
  }

  const now = new Date();

  await db.$transaction(async (tx) => {
    const accepted =
      partyRole === "buyer"
        ? await tx.deal.updateMany({
            where: {
              id: deal.id,
              status: "DRAFT",
              buyerTermsAcceptedAt: null,
            },
            data: {
              buyerTermsAcceptedAt: now,
              termsVersion: MANAGED_DEALS_TERMS_VERSION,
            },
          })
        : await tx.deal.updateMany({
            where: {
              id: deal.id,
              status: "DRAFT",
              supplierTermsAcceptedAt: null,
            },
            data: {
              supplierTermsAcceptedAt: now,
              termsVersion: MANAGED_DEALS_TERMS_VERSION,
            },
          });

    if (accepted.count === 1) {
      await appendDealEvent(tx, {
        dealId: deal.id,
        type: "TERMS_ACCEPTED_BY_PARTY",
        actorUserId: userId,
        actorOrganizationId: organizationId,
        payload: {
          party: partyRole,
          organizationId,
          termsVersion: MANAGED_DEALS_TERMS_VERSION,
          acceptedAt: now.toISOString(),
        },
      });
    }

    const current = await tx.deal.findUniqueOrThrow({
      where: { id: deal.id },
      select: {
        status: true,
        buyerTermsAcceptedAt: true,
        supplierTermsAcceptedAt: true,
      },
    });

    if (
      current.status === "DRAFT" &&
      current.buyerTermsAcceptedAt &&
      current.supplierTermsAcceptedAt
    ) {
      const transition = await tx.deal.updateMany({
        where: { id: deal.id, status: "DRAFT" },
        data: {
          status: "TERMS_ACCEPTED",
          termsAcceptedAt: now,
          termsVersion: MANAGED_DEALS_TERMS_VERSION,
        },
      });

      if (transition.count === 1) {
        await appendDealEvent(tx, {
          dealId: deal.id,
          type: "TERMS_ACCEPTED",
          actorUserId: userId,
          actorOrganizationId: organizationId,
          payload: {
            buyerOrganizationId: deal.buyerOrganizationId,
            supplierOrganizationId: deal.supplierOrganizationId,
            buyerTermsAcceptedAt: current.buyerTermsAcceptedAt.toISOString(),
            supplierTermsAcceptedAt:
              current.supplierTermsAcceptedAt.toISOString(),
            termsVersion: MANAGED_DEALS_TERMS_VERSION,
            termsAcceptedAt: now.toISOString(),
          },
        });
      }
    }
  });

  return getDeal({ db, organizationId, dealId: deal.id });
}

export async function listDealsForAdmin(args: {
  db: Db;
  status?: DealStatus;
  query?: string;
  limit?: number;
}): Promise<DealSummaryDto[]> {
  const { db, status, query, limit } = args;

  const records = await db.deal.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(query ? { title: { contains: query, mode: "insensitive" } } : {}),
    },
    include: dealSummaryInclude,
    orderBy: { createdAt: "desc" },
    take: Math.min(limit ?? 50, MAX_LIST_SIZE),
  });

  return records.map((record) => toSummary(record, null));
}

type MilestoneAction = "submit" | "accept" | "dispute";

export async function updateMilestone(args: {
  db: Db;
  organizationId: string;
  userId: string;
  role: string;
  input: {
    dealId: string;
    milestoneId: string;
    action: MilestoneAction;
  };
}): Promise<MilestoneDto & { dealStatus: DealStatus }> {
  const { db, organizationId, userId, role, input } = args;
  assertCanWriteManagedDeals(role);

  const deal = await db.deal.findFirst({
    where: {
      id: input.dealId,
      OR: [
        { buyerOrganizationId: organizationId },
        { supplierOrganizationId: organizationId },
      ],
    },
    select: {
      id: true,
      status: true,
      buyerOrganizationId: true,
      supplierOrganizationId: true,
      milestones: { select: { id: true, status: true } },
    },
  });

  if (!deal) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  const partyRole = dealRoleForOrganization(deal, organizationId);

  if (!partyRole) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  if (deal.status === "DRAFT") {
    throw new TRPCError({
      code: "CONFLICT",
      message:
        "Os termos do negócio ainda não foram aceites pelas duas partes.",
    });
  }

  if (deal.status === "CANCELLED") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "O negócio está cancelado.",
    });
  }

  if (deal.status === "DISPUTED" && input.action !== "dispute") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "O negócio está em disputa.",
    });
  }

  const milestone = deal.milestones.find(
    (candidate) => candidate.id === input.milestoneId,
  );

  if (!milestone) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  let nextMilestoneStatus: MilestoneStatus;
  let nextDealStatus: DealStatus = deal.status;
  let requiredRole: DealPartyRole | null = null;

  switch (input.action) {
    case "submit":
      requiredRole = "supplier";
      nextMilestoneStatus = "SUBMITTED";
      break;
    case "accept":
      requiredRole = "buyer";
      nextMilestoneStatus = "ACCEPTED";
      break;
    case "dispute":
      nextMilestoneStatus = "DISPUTED";
      nextDealStatus = "DISPUTED";
      break;
  }

  if (input.action !== "dispute") {
    const statuses = deal.milestones.map((candidate) =>
      candidate.id === milestone.id ? nextMilestoneStatus : candidate.status,
    );
    const allAccepted = statuses.every(
      (status) => status === "ACCEPTED" || status === "RELEASED",
    );
    const allDelivered = statuses.every(
      (status) =>
        status === "SUBMITTED" ||
        status === "ACCEPTED" ||
        status === "RELEASED",
    );

    if (allAccepted) {
      nextDealStatus = "ACCEPTED";
    } else if (allDelivered) {
      nextDealStatus = "DELIVERED";
    } else {
      nextDealStatus = "IN_PROGRESS";
    }
  }

  if (requiredRole && partyRole !== requiredRole) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        requiredRole === "supplier"
          ? "Apenas o fornecedor pode submeter o milestone."
          : "Apenas o comprador pode aceitar o milestone.",
    });
  }

  try {
    assertMilestoneTransition(milestone.status, nextMilestoneStatus);

    if (nextDealStatus !== deal.status) {
      assertDealTransition(deal.status, nextDealStatus);
    }
  } catch (error) {
    stateConflict(error);
  }

  const now = new Date();

  const updated = await db.$transaction(async (tx) => {
    const result = await tx.milestone.updateMany({
      where: { id: milestone.id, status: milestone.status },
      data: { status: nextMilestoneStatus },
    });

    if (result.count !== 1) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "O milestone foi alterado entretanto.",
      });
    }

    if (nextDealStatus !== deal.status) {
      await tx.deal.update({
        where: { id: deal.id },
        data: {
          status: nextDealStatus,
          ...(nextDealStatus === "ACCEPTED" ? { acceptedAt: now } : {}),
        },
      });

      await appendDealEvent(tx, {
        dealId: deal.id,
        type: "DEAL_STATUS_CHANGED",
        actorUserId: userId,
        actorOrganizationId: organizationId,
        payload: { from: deal.status, to: nextDealStatus },
      });
    }

    await appendDealEvent(tx, {
      dealId: deal.id,
      type: "MILESTONE_STATUS_CHANGED",
      actorUserId: userId,
      actorOrganizationId: organizationId,
      payload: {
        milestoneId: milestone.id,
        action: input.action,
        from: milestone.status,
        to: nextMilestoneStatus,
        dealStatus: nextDealStatus,
      },
    });

    return tx.milestone.findUniqueOrThrow({
      where: { id: milestone.id },
    });
  });

  return {
    ...toMilestoneDto(updated),
    dealStatus: nextDealStatus,
  };
}

type PaymentAction = "received" | "released";

export async function markDealPayment(args: {
  db: Db;
  adminUserId: string;
  input: { dealId: string; milestoneId: string; action: PaymentAction };
}): Promise<DealDetailDto> {
  const { db, adminUserId, input } = args;

  const deal = await db.deal.findUnique({
    where: { id: input.dealId },
    select: {
      id: true,
      status: true,
      currency: true,
      commissionAmount: true,
      milestones: { select: { id: true, status: true, amount: true } },
    },
  });

  if (!deal) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  if (deal.status === "DRAFT") {
    throw new TRPCError({
      code: "CONFLICT",
      message:
        "Os termos do negócio ainda não foram aceites pelas duas partes.",
    });
  }

  if (deal.status === "CANCELLED") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "O negócio está cancelado.",
    });
  }

  if (deal.status === "DISPUTED" && input.action !== "released") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "O negócio está em disputa.",
    });
  }

  const milestone = deal.milestones.find(
    (candidate) => candidate.id === input.milestoneId,
  );

  if (!milestone) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  let nextMilestoneStatus: MilestoneStatus;
  let nextDealStatus: DealStatus = deal.status;
  let eventType: "PAYMENT_RECEIVED" | "PAYMENT_RELEASED";

  if (input.action === "received") {
    nextMilestoneStatus = "FUNDED";
    eventType = "PAYMENT_RECEIVED";

    if (deal.status === "TERMS_ACCEPTED") {
      nextDealStatus = "IN_PROGRESS";
    }
  } else {
    nextMilestoneStatus = "RELEASED";
    eventType = "PAYMENT_RELEASED";

    const allReleased = deal.milestones.every((candidate) =>
      candidate.id === milestone.id
        ? nextMilestoneStatus === "RELEASED"
        : candidate.status === "RELEASED",
    );

    if (allReleased) {
      nextDealStatus = "COMPLETED";
    }
  }

  try {
    assertMilestoneTransition(milestone.status, nextMilestoneStatus);

    if (nextDealStatus !== deal.status) {
      assertDealTransition(deal.status, nextDealStatus);
    }
  } catch (error) {
    stateConflict(error);
  }

  const now = new Date();

  await db.$transaction(async (tx) => {
    const result = await tx.milestone.updateMany({
      where: { id: milestone.id, status: milestone.status },
      data: { status: nextMilestoneStatus },
    });

    if (result.count !== 1) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "O milestone foi alterado entretanto.",
      });
    }

    if (nextDealStatus !== deal.status) {
      await tx.deal.update({
        where: { id: deal.id },
        data: {
          status: nextDealStatus,
          ...(nextDealStatus === "COMPLETED" ? { completedAt: now } : {}),
        },
      });

      await appendDealEvent(tx, {
        dealId: deal.id,
        type: "DEAL_STATUS_CHANGED",
        actorUserId: adminUserId,
        payload: { from: deal.status, to: nextDealStatus },
      });
    }

    await appendDealEvent(tx, {
      dealId: deal.id,
      type: eventType,
      actorUserId: adminUserId,
      payload: {
        milestoneId: milestone.id,
        amount: milestone.amount.toFixed(2),
        action: input.action,
        dealStatus: nextDealStatus,
      },
    });

    if (nextMilestoneStatus === "RELEASED" && nextDealStatus === "COMPLETED") {
      const number = `CMD-${deal.id.toUpperCase()}`;
      const existingInvoice = await tx.commissionInvoice.findUnique({
        where: { number },
        select: { id: true },
      });

      if (!existingInvoice) {
        const invoice = await tx.commissionInvoice.create({
          data: {
            dealId: deal.id,
            number,
            amount: deal.commissionAmount,
            currency: deal.currency,
            status: "INVOICED",
            issuedAt: now,
          },
        });

        await appendDealEvent(tx, {
          dealId: deal.id,
          type: "COMMISSION_INVOICED",
          actorUserId: adminUserId,
          payload: {
            invoiceId: invoice.id,
            number: invoice.number,
            amount: invoice.amount.toFixed(2),
            currency: invoice.currency,
          },
        });
      }
    }
  });

  return getDealForAdmin({ db, dealId: deal.id });
}
