"use server";

import { TRPCError } from "@trpc/server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { toIntroductionReport } from "@/features/deals/presenters";
import type { IntroductionReport } from "@/features/deals/types";
import { auth } from "@/server/auth";
import { getPrisma } from "@/server/db/client";
import { reportDeal } from "@/server/modules/commissions/service";

export type ReportDealActionState = {
  status: "idle" | "success" | "error";
  /** Stable code translated by the client (`Commissions.report.errors.*`). */
  error: string | null;
  reportId: string | null;
  report: IntroductionReport | null;
};

const KNOWN_MESSAGES = new Set([
  "CONTRACT_REQUIRED",
  "DEAL_REPORT_EXISTS",
  "DEAL_REPORT_INVALID_AMOUNT",
  "DEAL_REPORT_INVALID_CURRENCY",
  "DEAL_REPORT_INVALID_DATE",
  "DEAL_REPORT_NOT_FOUND",
  "DEAL_REPORT_NOTES_TOO_LONG",
  "DEAL_REPORT_SELF_ORGANIZATION",
  "INTRODUCTION_NOT_ACCEPTED",
]);

function actionLocale(value: FormDataEntryValue | null): string {
  return typeof value === "string" && /^[a-z]{2}$/.test(value) ? value : "pt";
}

function normalizeAmount(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") return null;

  const amount = value.trim().replace(/\s+/g, "").replace(",", ".");

  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(amount)) {
    return null;
  }

  return amount;
}

function parseClosedAt(value: FormDataEntryValue | null): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  // A data é um dia de calendário. Fixar o meio-dia UTC evita que o fuso
  // horário faça o negócio aparecer no dia anterior ou seguinte.
  const date = new Date(`${value}T12:00:00.000Z`);

  return Number.isNaN(date.getTime()) ? null : date;
}

function reportErrorKey(error: unknown): string {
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
        return "DEAL_REPORT_EXISTS";
      case "PRECONDITION_FAILED":
        return "INTRODUCTION_NOT_ACCEPTED";
      default:
        return "UNKNOWN";
    }
  }

  return "UNKNOWN";
}

/**
 * Ação da empresa que reporta um negócio fechado. A autorização verdadeira
 * vive no serviço (`reportDeal`); aqui só se resolve a sessão/organização e se
 * validam os campos do formulário.
 */
export async function reportDealAction(
  _previousState: ReportDealActionState,
  formData: FormData,
): Promise<ReportDealActionState> {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    return {
      status: "error",
      error: "UNAUTHORIZED",
      reportId: null,
      report: null,
    };
  }

  const organizationId = session.session.activeOrganizationId;

  if (!organizationId) {
    return {
      status: "error",
      error: "FORBIDDEN",
      reportId: null,
      report: null,
    };
  }

  const db = getPrisma();
  const membership = await db.member.findFirst({
    where: { userId: session.user.id, organizationId },
    select: { role: true },
  });

  if (!membership) {
    return {
      status: "error",
      error: "FORBIDDEN",
      reportId: null,
      report: null,
    };
  }

  const introductionId = formData.get("introductionId");

  if (typeof introductionId !== "string" || introductionId.length === 0) {
    return {
      status: "error",
      error: "DEAL_REPORT_NOT_FOUND",
      reportId: null,
      report: null,
    };
  }

  const amount = normalizeAmount(formData.get("amount"));

  if (!amount) {
    return {
      status: "error",
      error: "DEAL_REPORT_INVALID_AMOUNT",
      reportId: null,
      report: null,
    };
  }

  const closedAt = parseClosedAt(formData.get("closedAt"));

  if (!closedAt) {
    return {
      status: "error",
      error: "DEAL_REPORT_INVALID_DATE",
      reportId: null,
      report: null,
    };
  }

  const currencyValue = formData.get("currency");
  const currency =
    typeof currencyValue === "string" ? currencyValue : undefined;
  const notesValue = formData.get("notes");
  const notes = typeof notesValue === "string" ? notesValue : undefined;

  try {
    const report = await reportDeal({
      db,
      organizationId,
      userId: session.user.id,
      role: membership.role,
      introductionId,
      amount,
      currency,
      closedAt,
      notes,
    });

    const locale = actionLocale(formData.get("locale"));
    revalidatePath(`/${locale}/company/deals`);
    revalidatePath(`/${locale}/admin/commissions`);
    revalidatePath(`/${locale}/admin/commissions/${report.id}`);

    return {
      status: "success",
      error: null,
      reportId: report.id,
      report: toIntroductionReport(report),
    };
  } catch (error) {
    return {
      status: "error",
      error: reportErrorKey(error),
      reportId: null,
      report: null,
    };
  }
}
