"use server";

import { TRPCError } from "@trpc/server";
import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/server/auth/platform-admin";
import { getPrisma } from "@/server/db/client";
import {
  confirmDeal,
  disputeDeal,
  markInvoice,
} from "@/server/modules/commissions/service";

export type AdminReportActionState = {
  error: string | null;
  success: string | null;
};

const REPORT_ACTIONS = new Set(["confirm", "dispute"]);
const INVOICE_ACTIONS = new Set(["INVOICED", "PAID", "WAIVED"]);

const KNOWN_MESSAGES = new Set([
  "ADMIN_FORBIDDEN",
  "DEAL_REPORT_CHANGED",
  "DEAL_REPORT_INVALID_DATE",
  "DEAL_REPORT_INVALID_INVOICE_TRANSITION",
  "DEAL_REPORT_INVOICE_NUMBER_INVALID",
  "DEAL_REPORT_INVOICE_NUMBER_REQUIRED",
  "DEAL_REPORT_NOT_CONFIRMED",
  "DEAL_REPORT_NOT_DISPUTABLE",
  "DEAL_REPORT_NOT_FOUND",
  "DEAL_REPORT_NOT_REPORTED",
  "DEAL_REPORT_REPORTER_CANNOT_CONFIRM",
]);

function actionLocale(value: FormDataEntryValue | null): string {
  return typeof value === "string" && /^[a-z]{2}$/.test(value) ? value : "pt";
}

function actionErrorKey(error: unknown): string {
  if (error instanceof TRPCError) {
    if (KNOWN_MESSAGES.has(error.message)) {
      return error.message;
    }

    switch (error.code) {
      case "UNAUTHORIZED":
        return "UNAUTHORIZED";
      case "FORBIDDEN":
        return "FORBIDDEN";
      case "NOT_FOUND":
        return "DEAL_REPORT_NOT_FOUND";
      case "CONFLICT":
        return "DEAL_REPORT_CHANGED";
      case "PRECONDITION_FAILED":
        return "DEAL_REPORT_NOT_CONFIRMED";
      case "BAD_REQUEST":
        return "INVALID_INPUT";
      default:
        return "UNKNOWN";
    }
  }

  return "UNKNOWN";
}

function parseOptionalDate(
  value: FormDataEntryValue | null,
): Date | undefined | null {
  if (typeof value !== "string" || value.length === 0) {
    return undefined;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T12:00:00.000Z`);

  return Number.isNaN(date.getTime()) ? null : date;
}

async function revalidateCommissions(locale: string, reportId: string) {
  revalidatePath(`/${locale}/admin/commissions`);
  revalidatePath(`/${locale}/admin/commissions/${reportId}`);
  revalidatePath(`/${locale}/company/deals`);
}

/**
 * Confirmação/disputa manual no back office. O serviço permite a overrides de
 * plataforma, mas continua a bloquear a organização que reportou o negócio.
 */
export async function reviewDealReportAction(
  _previousState: AdminReportActionState,
  formData: FormData,
): Promise<AdminReportActionState> {
  const locale = actionLocale(formData.get("locale"));
  const session = await requirePlatformAdmin(locale);
  const reportId = formData.get("reportId");
  const action = formData.get("action");

  if (typeof reportId !== "string" || reportId.length === 0) {
    return { error: "DEAL_REPORT_NOT_FOUND", success: null };
  }

  if (typeof action !== "string" || !REPORT_ACTIONS.has(action)) {
    return { error: "INVALID_INPUT", success: null };
  }

  try {
    if (action === "confirm") {
      await confirmDeal({
        db: getPrisma(),
        reportId,
        userId: session.user.id,
        adminEmail: session.user.email,
      });
    } else {
      await disputeDeal({
        db: getPrisma(),
        reportId,
        userId: session.user.id,
        adminEmail: session.user.email,
      });
    }

    await revalidateCommissions(locale, reportId);

    return {
      error: null,
      success: action === "confirm" ? "confirmed" : "disputed",
    };
  } catch (error) {
    return { error: actionErrorKey(error), success: null };
  }
}

/**
 * Faturação manual: INVOICED -> PAID, com isenção possível a partir de
 * PENDING/INVOICED. Só o back office pode alterar o estado da fatura.
 */
export async function markInvoiceAction(
  _previousState: AdminReportActionState,
  formData: FormData,
): Promise<AdminReportActionState> {
  const locale = actionLocale(formData.get("locale"));
  const session = await requirePlatformAdmin(locale);
  const reportId = formData.get("reportId");
  const invoiceStatus = formData.get("invoiceStatus");

  if (typeof reportId !== "string" || reportId.length === 0) {
    return { error: "DEAL_REPORT_NOT_FOUND", success: null };
  }

  if (
    typeof invoiceStatus !== "string" ||
    !INVOICE_ACTIONS.has(invoiceStatus)
  ) {
    return { error: "INVALID_INPUT", success: null };
  }

  const invoiceNumberValue = formData.get("invoiceNumber");
  const invoiceNumber =
    typeof invoiceNumberValue === "string" &&
    invoiceNumberValue.trim().length > 0
      ? invoiceNumberValue
      : undefined;
  const invoicedAt = parseOptionalDate(formData.get("invoicedAt"));
  const paidAt = parseOptionalDate(formData.get("paidAt"));

  if (invoicedAt === null || paidAt === null) {
    return { error: "DEAL_REPORT_INVALID_DATE", success: null };
  }

  try {
    await markInvoice({
      db: getPrisma(),
      adminUserId: session.user.id,
      adminEmail: session.user.email,
      reportId,
      invoiceStatus: invoiceStatus as "INVOICED" | "PAID" | "WAIVED",
      invoiceNumber,
      invoicedAt,
      paidAt,
    });

    await revalidateCommissions(locale, reportId);

    return {
      error: null,
      success:
        invoiceStatus === "INVOICED"
          ? "invoiced"
          : invoiceStatus === "PAID"
            ? "paid"
            : "waived",
    };
  } catch (error) {
    return { error: actionErrorKey(error), success: null };
  }
}
