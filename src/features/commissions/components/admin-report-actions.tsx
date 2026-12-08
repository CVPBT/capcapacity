"use client";

import { BadgeCheck, FileText, Gavel } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useId } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  type AdminReportActionState,
  markInvoiceAction,
  reviewDealReportAction,
} from "@/features/commissions/admin-actions";
import type {
  DealReportInvoiceStatusValue,
  DealReportStatusValue,
} from "@/features/commissions/status";

type Props = {
  locale: string;
  reportId: string;
  status: DealReportStatusValue;
  invoiceStatus: DealReportInvoiceStatusValue;
  invoiceNumber: string | null;
};

const INITIAL_STATE: AdminReportActionState = { error: null, success: null };

const ERROR_KEYS: Record<string, string> = {
  ADMIN_FORBIDDEN: "errors.ADMIN_FORBIDDEN",
  DEAL_REPORT_CHANGED: "errors.changed",
  DEAL_REPORT_INVALID_DATE: "errors.invalidDate",
  DEAL_REPORT_INVALID_INVOICE_TRANSITION: "errors.invalidTransition",
  DEAL_REPORT_INVOICE_NUMBER_INVALID: "errors.invoiceNumberInvalid",
  DEAL_REPORT_INVOICE_NUMBER_REQUIRED: "errors.invoiceNumberRequired",
  DEAL_REPORT_NOT_CONFIRMED: "errors.notConfirmed",
  DEAL_REPORT_NOT_DISPUTABLE: "errors.notDisputable",
  DEAL_REPORT_NOT_FOUND: "errors.notFound",
  DEAL_REPORT_NOT_REPORTED: "errors.notReported",
  DEAL_REPORT_REPORTER_CANNOT_CONFIRM: "errors.reporterCannotConfirm",
  FORBIDDEN: "errors.FORBIDDEN",
  INVALID_INPUT: "errors.invalidInput",
  UNAUTHORIZED: "errors.UNAUTHORIZED",
  UNKNOWN: "errors.generic",
};

function errorLabel(
  error: string | null,
  t: (key: string) => string,
): string | null {
  if (!error) return null;

  return t(ERROR_KEYS[error] ?? "errors.generic");
}

function AdminReportActions({
  locale,
  reportId,
  status,
  invoiceStatus,
  invoiceNumber,
}: Props) {
  const t = useTranslations("Admin.commissions");
  const tStatus = useTranslations("Admin.commissions.statuses");
  const tInvoiceStatus = useTranslations("Admin.commissions.invoiceStatuses");
  const [reviewState, reviewAction, reviewPending] = useActionState<
    AdminReportActionState,
    FormData
  >(reviewDealReportAction, INITIAL_STATE);
  const [invoiceState, invoiceAction, invoicePending] = useActionState<
    AdminReportActionState,
    FormData
  >(markInvoiceAction, INITIAL_STATE);
  const invoiceNumberId = useId();
  const invoicedAtId = useId();
  const paidAtId = useId();
  const canConfirm = status === "REPORTED";
  const canDispute = status === "REPORTED" || status === "CONFIRMED";
  const canInvoice =
    status === "CONFIRMED" &&
    (invoiceStatus === "PENDING" || invoiceStatus === "INVOICED");
  const reviewError = errorLabel(reviewState.error, t);
  const invoiceError = errorLabel(invoiceState.error, t);

  return (
    <div className="flex flex-col gap-5">
      {reviewState.success ? (
        <Alert variant="info" title={t("notices.reviewSaved")} role="status" />
      ) : null}

      {reviewError ? (
        <Alert variant="danger" title={t("reviewErrorTitle")}>
          <p>{reviewError}</p>
        </Alert>
      ) : null}

      <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <Gavel
            aria-hidden="true"
            className="size-4 text-muted-foreground"
            strokeWidth={1.75}
          />
          <h3 className="font-heading text-base font-semibold">
            {t("reviewTitle")}
          </h3>
        </div>
        <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
          {t("reviewBody")}
        </p>

        {canConfirm || canDispute ? (
          <form action={reviewAction} className="flex flex-wrap gap-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="reportId" value={reportId} />
            {canConfirm ? (
              <Button
                type="submit"
                size="sm"
                name="action"
                value="confirm"
                disabled={reviewPending}
              >
                <BadgeCheck aria-hidden="true" />
                {reviewPending ? t("saving") : t("confirm")}
              </Button>
            ) : null}
            {canDispute ? (
              <Button
                type="submit"
                size="sm"
                variant="destructive"
                name="action"
                value="dispute"
                disabled={reviewPending}
              >
                {t("dispute")}
              </Button>
            ) : null}
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("reviewClosed", { status: tStatus(status) })}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <FileText
            aria-hidden="true"
            className="size-4 text-muted-foreground"
            strokeWidth={1.75}
          />
          <h3 className="font-heading text-base font-semibold">
            {t("invoiceTitle")}
          </h3>
        </div>

        {invoiceState.success ? (
          <Alert
            variant="info"
            title={t(`notices.${invoiceState.success}`)}
            role="status"
          />
        ) : null}

        {invoiceError ? (
          <Alert variant="danger" title={t("invoiceErrorTitle")}>
            <p>{invoiceError}</p>
          </Alert>
        ) : null}

        {canInvoice ? (
          <form action={invoiceAction} className="flex flex-col gap-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="reportId" value={reportId} />

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor={invoiceNumberId}>{t("invoiceNumber")}</Label>
                <Input
                  id={invoiceNumberId}
                  name="invoiceNumber"
                  defaultValue={invoiceNumber ?? ""}
                  maxLength={80}
                  autoComplete="off"
                  placeholder="FT 2026/001"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={invoicedAtId}>{t("invoicedAt")}</Label>
                <Input id={invoicedAtId} name="invoicedAt" type="date" />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={paidAtId}>{t("paidAt")}</Label>
                <Input id={paidAtId} name="paidAt" type="date" />
              </div>
            </div>

            <p className="text-xs text-muted-foreground">{t("invoiceHint")}</p>

            <div className="flex flex-wrap gap-2">
              {invoiceStatus === "PENDING" ? (
                <Button
                  type="submit"
                  size="sm"
                  name="invoiceStatus"
                  value="INVOICED"
                  disabled={invoicePending}
                >
                  {invoicePending ? t("saving") : t("markInvoiced")}
                </Button>
              ) : null}

              {invoiceStatus === "INVOICED" ? (
                <Button
                  type="submit"
                  size="sm"
                  name="invoiceStatus"
                  value="PAID"
                  disabled={invoicePending}
                >
                  {invoicePending ? t("saving") : t("markPaid")}
                </Button>
              ) : null}

              <Button
                type="submit"
                size="sm"
                variant="outline"
                name="invoiceStatus"
                value="WAIVED"
                disabled={invoicePending}
              >
                {t("markWaived")}
              </Button>
            </div>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            {status !== "CONFIRMED"
              ? t("invoiceNeedsConfirmation")
              : t("invoiceClosed", {
                  invoiceStatus: tInvoiceStatus(invoiceStatus),
                })}
          </p>
        )}
      </section>
    </div>
  );
}

export { AdminReportActions };
