import { TRPCError } from "@trpc/server";
import type {
  DealReportInvoiceStatus,
  DealReportStatus,
  PrismaClient,
} from "@/generated/prisma/client";
import { Prisma } from "@/generated/prisma/client";
import { requireActiveContract } from "@/server/modules/contracts/service";
import { assertCanWriteManagedDeals } from "@/server/modules/deals/access";
import {
  CommissionError,
  calculateCommission,
  type DecimalInput,
} from "@/server/modules/deals/commission";
import { isUniqueConstraintError } from "@/server/modules/deals/errors";
import { isPlatformAdmin } from "@/server/platform/admin";
import { logger } from "@/server/platform/logger";

type Db = PrismaClient;

const MAX_AMOUNT = new Prisma.Decimal("999999999999.99");
const MAX_NOTES_LENGTH = 2000;
const LIST_LIMIT_DEFAULT = 100;
const LIST_LIMIT_MAX = 200;

const reportSelect = {
  id: true,
  introductionId: true,
  reporterOrganizationId: true,
  reporterUserId: true,
  counterpartOrganizationId: true,
  amount: true,
  currency: true,
  closedAt: true,
  status: true,
  commissionRate: true,
  commissionAmount: true,
  invoiceStatus: true,
  invoiceNumber: true,
  invoicedAt: true,
  paidAt: true,
  notes: true,
  confirmedAt: true,
  confirmedByUserId: true,
  createdAt: true,
  updatedAt: true,
  reporterOrganization: { select: { id: true, name: true, slug: true } },
  counterpartOrganization: { select: { id: true, name: true, slug: true } },
  reporterUser: { select: { id: true, name: true } },
  confirmedByUser: { select: { id: true, name: true } },
  introduction: {
    select: {
      id: true,
      status: true,
      createdAt: true,
      message: true,
      offer: { select: { id: true, title: true } },
      need: { select: { id: true, title: true } },
      fromOrganization: { select: { id: true, name: true, slug: true } },
      toOrganization: { select: { id: true, name: true, slug: true } },
    },
  },
} as const satisfies Prisma.DealReportSelect;

type DealReportRecord = Prisma.DealReportGetPayload<{
  select: typeof reportSelect;
}>;

export type DealReportOrganization = {
  id: string;
  name: string;
  slug: string;
};

export type DealReportUser = {
  id: string;
  name: string;
};

/**
 * Snapshot de um negócio reportado. Os valores monetários são strings
 * decimais para atravessarem a fronteira RSC/Client sem perder precisão.
 */
export type DealReportDto = {
  id: string;
  introductionId: string;
  reporterOrganizationId: string;
  reporterUserId: string;
  counterpartOrganizationId: string;
  reporterOrganization: DealReportOrganization;
  counterpartOrganization: DealReportOrganization;
  reporterUser: DealReportUser;
  confirmedByUser: DealReportUser | null;
  amount: string;
  currency: string;
  closedAt: Date;
  status: DealReportStatus;
  commissionRate: string;
  commissionAmount: string;
  invoiceStatus: DealReportInvoiceStatus;
  invoiceNumber: string | null;
  invoicedAt: Date | null;
  paidAt: Date | null;
  notes: string | null;
  confirmedAt: Date | null;
  confirmedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
  introduction: {
    id: string;
    status: string;
    createdAt: Date;
    message: string | null;
    offer: { id: string; title: string } | null;
    need: { id: string; title: string } | null;
    fromOrganization: DealReportOrganization;
    toOrganization: DealReportOrganization;
  };
};

function toDealReportDto(record: DealReportRecord): DealReportDto {
  return {
    ...record,
    amount: record.amount.toFixed(2),
    commissionRate: record.commissionRate.toFixed(4),
    commissionAmount: record.commissionAmount.toFixed(2),
  };
}

function badRequest(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

function notFound(): never {
  throw new TRPCError({ code: "NOT_FOUND", message: "DEAL_REPORT_NOT_FOUND" });
}

function parseAmount(value: DecimalInput): Prisma.Decimal {
  let decimal: Prisma.Decimal;

  try {
    decimal = new Prisma.Decimal(value);
  } catch {
    return badRequest("DEAL_REPORT_INVALID_AMOUNT");
  }

  if (!decimal.isFinite() || decimal.isZero() || decimal.isNegative()) {
    return badRequest("DEAL_REPORT_INVALID_AMOUNT");
  }

  if (decimal.greaterThan(MAX_AMOUNT)) {
    return badRequest("DEAL_REPORT_INVALID_AMOUNT");
  }

  return decimal.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

function parseCurrency(value: string | undefined): string {
  const currency = (value ?? "EUR").trim().toUpperCase();

  if (!/^[A-Z]{3}$/.test(currency)) {
    return badRequest("DEAL_REPORT_INVALID_CURRENCY");
  }

  return currency;
}

function parseDate(value: Date | string, code: string): Date {
  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return badRequest(code);
  }

  return date;
}

function parseOptionalDate(
  value: Date | string | null | undefined,
  code: string,
): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;

  return parseDate(value, code);
}

function parseNotes(value: string | undefined): string | null {
  const notes = value?.trim() || null;

  if (notes && notes.length > MAX_NOTES_LENGTH) {
    return badRequest("DEAL_REPORT_NOTES_TOO_LONG");
  }

  return notes;
}

function parseInvoiceNumber(value: string | null | undefined): string | null {
  const invoiceNumber = value?.trim() || null;

  if (invoiceNumber && invoiceNumber.length > 80) {
    return badRequest("DEAL_REPORT_INVOICE_NUMBER_INVALID");
  }

  return invoiceNumber;
}

function requireAdmin(adminEmail: string | undefined): void {
  if (!isPlatformAdmin(adminEmail)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "ADMIN_FORBIDDEN" });
  }
}

/**
 * Uma empresa declara um negócio fechado a partir de uma introdução aceite.
 *
 * Só uma das partes pode reportar, o contrato da organização tem de estar
 * ativo e a introdução tem de estar aceite. A comissão é calculada neste
 * momento e guardada como snapshot; alterações futuras à política não mexem
 * no registo histórico.
 */
export async function reportDeal(args: {
  db: Db;
  organizationId: string;
  userId: string;
  role: string;
  introductionId: string;
  amount: DecimalInput;
  currency?: string;
  closedAt: Date | string;
  notes?: string;
}): Promise<DealReportDto> {
  const {
    db,
    organizationId,
    userId,
    role,
    introductionId,
    amount,
    closedAt,
    notes,
  } = args;

  assertCanWriteManagedDeals(role);
  await requireActiveContract(db, organizationId);

  const introduction = await db.introduction.findUnique({
    where: { id: introductionId },
    select: {
      id: true,
      status: true,
      fromOrganizationId: true,
      toOrganizationId: true,
    },
  });

  // Fora das partes, a introdução não existe. Nunca revelar contactos nem
  // sequer a existência do negócio.
  if (
    !introduction ||
    (introduction.fromOrganizationId !== organizationId &&
      introduction.toOrganizationId !== organizationId)
  ) {
    return notFound();
  }

  if (introduction.fromOrganizationId === introduction.toOrganizationId) {
    return badRequest("DEAL_REPORT_SELF_ORGANIZATION");
  }

  if (introduction.status !== "ACCEPTED") {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "INTRODUCTION_NOT_ACCEPTED",
    });
  }

  const existing = await db.dealReport.findUnique({
    where: { introductionId },
    select: { id: true },
  });

  if (existing) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "DEAL_REPORT_EXISTS",
    });
  }

  const reporterOrganizationId = organizationId;
  const counterpartOrganizationId =
    introduction.fromOrganizationId === organizationId
      ? introduction.toOrganizationId
      : introduction.fromOrganizationId;

  const parsedAmount = parseAmount(amount);
  const currency = parseCurrency(args.currency);
  const closedAtDate = parseDate(closedAt, "DEAL_REPORT_INVALID_DATE");
  const parsedNotes = parseNotes(notes);

  let commission: ReturnType<typeof calculateCommission>;

  try {
    commission = calculateCommission({ amount: parsedAmount });
  } catch (error) {
    if (error instanceof CommissionError) {
      return badRequest("DEAL_REPORT_INVALID_AMOUNT");
    }

    throw error;
  }

  let created: DealReportRecord;

  try {
    created = await db.dealReport.create({
      data: {
        introductionId,
        reporterOrganizationId,
        reporterUserId: userId,
        counterpartOrganizationId,
        amount: parsedAmount,
        currency,
        closedAt: closedAtDate,
        status: "REPORTED",
        commissionRate: commission.rate,
        commissionAmount: commission.amount,
        invoiceStatus: "PENDING",
        notes: parsedNotes,
      },
      select: reportSelect,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "DEAL_REPORT_EXISTS",
      });
    }

    throw error;
  }

  logger.info("commissions.deal_reported", {
    reportId: created.id,
    introductionId,
    reporterOrganizationId,
    counterpartOrganizationId,
    actorUserId: userId,
    amount: created.amount.toFixed(2),
    currency: created.currency,
    commissionRate: created.commissionRate.toFixed(4),
    commissionAmount: created.commissionAmount.toFixed(2),
  });

  return toDealReportDto(created);
}

type ReviewActor = {
  db: Db;
  reportId: string;
  userId: string;
  role?: string;
  organizationId?: string;
  adminEmail?: string;
};

async function loadReportForReview(db: Db, reportId: string) {
  const report = await db.dealReport.findUnique({
    where: { id: reportId },
    select: {
      id: true,
      introductionId: true,
      reporterOrganizationId: true,
      reporterUserId: true,
      counterpartOrganizationId: true,
      status: true,
      invoiceStatus: true,
    },
  });

  if (!report) {
    return notFound();
  }

  return report;
}

async function authorizeReviewActor(
  args: ReviewActor,
  report: {
    reporterOrganizationId: string;
    reporterUserId: string;
    counterpartOrganizationId: string;
  },
): Promise<"admin" | "counterpart"> {
  const admin = isPlatformAdmin(args.adminEmail);

  // O back office pode confirmar em nome da contraparte mesmo que o admin
  // pertença à organização que reportou; o evento fica auditado como admin.
  if (admin) {
    return "admin";
  }

  if (args.organizationId === report.reporterOrganizationId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "DEAL_REPORT_REPORTER_CANNOT_CONFIRM",
    });
  }

  if (args.userId === report.reporterUserId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "DEAL_REPORT_REPORTER_CANNOT_CONFIRM",
    });
  }

  if (!args.organizationId || !args.role) {
    throw new TRPCError({ code: "FORBIDDEN", message: "ADMIN_FORBIDDEN" });
  }

  assertCanWriteManagedDeals(args.role);
  await requireActiveContract(args.db, args.organizationId);

  if (args.organizationId !== report.counterpartOrganizationId) {
    return notFound();
  }

  return "counterpart";
}

/**
 * A contraparte confirma o negócio reportado. A organização que reportou
 * nunca pode confirmar o próprio registo. O back office pode confirmar em
 * nome da contraparte através da allowlist de administração.
 */
export async function confirmDeal(args: ReviewActor): Promise<DealReportDto> {
  const { db, reportId, userId } = args;
  const report = await loadReportForReview(db, reportId);
  const actorKind = await authorizeReviewActor(args, report);

  if (report.status !== "REPORTED") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "DEAL_REPORT_NOT_REPORTED",
    });
  }

  const now = new Date();
  const result = await db.dealReport.updateMany({
    where: { id: reportId, status: "REPORTED" },
    data: {
      status: "CONFIRMED",
      confirmedAt: now,
      confirmedByUserId: userId,
    },
  });

  if (result.count !== 1) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "DEAL_REPORT_CHANGED",
    });
  }

  logger.info("commissions.deal_confirmed", {
    reportId,
    introductionId: report.introductionId,
    reporterOrganizationId: report.reporterOrganizationId,
    counterpartOrganizationId: report.counterpartOrganizationId,
    actorUserId: userId,
    actorKind,
  });

  return getReportDto(db, reportId);
}

/**
 * A contraparte (ou o back office) contesta um negócio reportado ou já
 * confirmado. O registo não é apagado: fica como evidência para resolução
 * manual.
 */
export async function disputeDeal(args: ReviewActor): Promise<DealReportDto> {
  const { db, reportId, userId } = args;
  const report = await loadReportForReview(db, reportId);
  const actorKind = await authorizeReviewActor(args, report);

  if (report.status !== "REPORTED" && report.status !== "CONFIRMED") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "DEAL_REPORT_NOT_DISPUTABLE",
    });
  }

  const result = await db.dealReport.updateMany({
    where: {
      id: reportId,
      status: { in: ["REPORTED", "CONFIRMED"] },
    },
    data: { status: "DISPUTED" },
  });

  if (result.count !== 1) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "DEAL_REPORT_CHANGED",
    });
  }

  logger.info("commissions.deal_disputed", {
    reportId,
    introductionId: report.introductionId,
    reporterOrganizationId: report.reporterOrganizationId,
    counterpartOrganizationId: report.counterpartOrganizationId,
    actorUserId: userId,
    actorKind,
    previousStatus: report.status,
  });

  return getReportDto(db, reportId);
}

async function getReportDto(db: Db, reportId: string): Promise<DealReportDto> {
  const report = await db.dealReport.findUnique({
    where: { id: reportId },
    select: reportSelect,
  });

  if (!report) {
    return notFound();
  }

  return toDealReportDto(report);
}

export async function listDealsForAdmin(args: {
  db: Db;
  adminEmail: string | undefined;
  status?: DealReportStatus;
  invoiceStatus?: DealReportInvoiceStatus;
  limit?: number;
}): Promise<DealReportDto[]> {
  requireAdmin(args.adminEmail);

  const limit = Math.min(
    Math.max(args.limit ?? LIST_LIMIT_DEFAULT, 1),
    LIST_LIMIT_MAX,
  );

  const reports = await args.db.dealReport.findMany({
    where: {
      ...(args.status ? { status: args.status } : {}),
      ...(args.invoiceStatus ? { invoiceStatus: args.invoiceStatus } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    select: reportSelect,
  });

  return reports.map(toDealReportDto);
}

export async function getDealForAdmin(args: {
  db: Db;
  adminEmail: string | undefined;
  reportId: string;
}): Promise<DealReportDto | null> {
  requireAdmin(args.adminEmail);

  const report = await args.db.dealReport.findUnique({
    where: { id: args.reportId },
    select: reportSelect,
  });

  return report ? toDealReportDto(report) : null;
}

const INVOICE_TRANSITIONS: Record<DealReportInvoiceStatus, string[]> = {
  PENDING: ["INVOICED", "WAIVED"],
  INVOICED: ["PAID", "WAIVED"],
  PAID: [],
  WAIVED: [],
};

/**
 * Faturação manual do back office. O estado do negócio (confirmado/disputado)
 * é separado do estado da fatura. Só negócios confirmados podem ser faturados
 * ou pagos; uma disputa pode ser encerrada com isenção (WAIVED).
 */
export async function markInvoice(args: {
  db: Db;
  adminUserId: string;
  adminEmail: string | undefined;
  reportId: string;
  invoiceStatus: DealReportInvoiceStatus;
  invoiceNumber?: string | null;
  invoicedAt?: Date | string | null;
  paidAt?: Date | string | null;
}): Promise<DealReportDto> {
  const { db, adminEmail, adminUserId, reportId, invoiceStatus } = args;
  requireAdmin(adminEmail);

  const report = await db.dealReport.findUnique({
    where: { id: reportId },
    select: {
      id: true,
      introductionId: true,
      reporterOrganizationId: true,
      counterpartOrganizationId: true,
      status: true,
      invoiceStatus: true,
      invoiceNumber: true,
      invoicedAt: true,
    },
  });

  if (!report) {
    return notFound();
  }

  if (!INVOICE_TRANSITIONS[report.invoiceStatus]?.includes(invoiceStatus)) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "DEAL_REPORT_INVALID_INVOICE_TRANSITION",
    });
  }

  if (
    (invoiceStatus === "INVOICED" || invoiceStatus === "PAID") &&
    report.status !== "CONFIRMED"
  ) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "DEAL_REPORT_NOT_CONFIRMED",
    });
  }

  const now = new Date();
  const invoiceNumber = parseInvoiceNumber(
    args.invoiceNumber === undefined
      ? report.invoiceNumber
      : args.invoiceNumber,
  );
  const parsedInvoicedAt = parseOptionalDate(
    args.invoicedAt,
    "DEAL_REPORT_INVALID_DATE",
  );
  const parsedPaidAt = parseOptionalDate(
    args.paidAt,
    "DEAL_REPORT_INVALID_DATE",
  );

  let data: Prisma.DealReportUpdateManyMutationInput;

  switch (invoiceStatus) {
    case "INVOICED": {
      if (!invoiceNumber) {
        return badRequest("DEAL_REPORT_INVOICE_NUMBER_REQUIRED");
      }

      data = {
        invoiceStatus: "INVOICED",
        invoiceNumber,
        invoicedAt: parsedInvoicedAt ?? now,
      };
      break;
    }
    case "PAID": {
      const invoicedAt = parsedInvoicedAt ?? report.invoicedAt ?? now;
      const paidAt = parsedPaidAt ?? now;

      if (!invoiceNumber) {
        return badRequest("DEAL_REPORT_INVOICE_NUMBER_REQUIRED");
      }

      if (paidAt.getTime() < invoicedAt.getTime()) {
        return badRequest("DEAL_REPORT_INVALID_DATE");
      }

      data = {
        invoiceStatus: "PAID",
        invoiceNumber,
        invoicedAt,
        paidAt,
      };
      break;
    }
    case "WAIVED": {
      data = {
        invoiceStatus: "WAIVED",
        invoiceNumber,
      };
      break;
    }
    default: {
      return badRequest("DEAL_REPORT_INVALID_INVOICE_TRANSITION");
    }
  }

  const result = await db.dealReport.updateMany({
    where: { id: reportId, invoiceStatus: report.invoiceStatus },
    data,
  });

  if (result.count !== 1) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "DEAL_REPORT_CHANGED",
    });
  }

  logger.info("commissions.invoice_updated", {
    reportId,
    introductionId: report.introductionId,
    reporterOrganizationId: report.reporterOrganizationId,
    counterpartOrganizationId: report.counterpartOrganizationId,
    actorUserId: adminUserId,
    actorKind: "admin",
    previousInvoiceStatus: report.invoiceStatus,
    invoiceStatus,
    invoiceNumber,
    invoicedAt: data.invoicedAt ?? undefined,
    paidAt: data.paidAt ?? undefined,
  });

  return getReportDto(db, reportId);
}
