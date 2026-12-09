"use client";

import { CircleAlert, CircleCheck, HandCoins } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  confirmDealReportAction,
  disputeDealReportAction,
} from "@/features/commissions/actions";
import { DealDialog } from "@/features/deals/components/deal-dialog";
import { formatMoney } from "@/features/deals/format";
import type { IntroductionReport } from "@/features/deals/types";

type Props = {
  report: IntroductionReport;
  viewerOrganizationId: string;
  counterpartName: string;
  canWrite: boolean;
  onUpdated: (report: IntroductionReport) => void;
};

type BadgeVariant = "neutral" | "outline" | "success" | "warning" | "danger";

const STATUS_VARIANT: Record<IntroductionReport["status"], BadgeVariant> = {
  reported: "warning",
  confirmed: "success",
  disputed: "danger",
  cancelled: "neutral",
};

const ERROR_KEYS: Record<string, string> = {
  ADMIN_FORBIDDEN: "errors.forbidden",
  CONTRACT_REQUIRED: "errors.contractRequired",
  DEAL_REPORT_CHANGED: "errors.changed",
  DEAL_REPORT_NOT_DISPUTABLE: "errors.notDisputable",
  DEAL_REPORT_NOT_FOUND: "errors.notFound",
  DEAL_REPORT_NOT_REPORTED: "errors.notReported",
  DEAL_REPORT_REPORTER_CANNOT_CONFIRM: "errors.reporterCannotConfirm",
  FORBIDDEN: "errors.forbidden",
  UNAUTHORIZED: "errors.unauthorized",
  UNKNOWN: "errors.unknown",
};

/**
 * Estado do negócio comunicado. A contraparte confirma ou contesta; a empresa
 * que reportou só vê o estado. O cartão atualiza-se sem reload através de
 * `onUpdated`.
 */
function DealReportPanel({
  report,
  viewerOrganizationId,
  counterpartName,
  canWrite,
  onUpdated,
}: Props) {
  const t = useTranslations("Commissions.review");
  const locale = useLocale();
  const [dialog, setDialog] = useState<"confirm" | "dispute" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const isReporter = report.reporterOrganizationId === viewerOrganizationId;
  const amount = formatMoney(report.amount, report.currency, locale);
  const commission = formatMoney(
    report.commissionAmount,
    report.currency,
    locale,
  );
  const errorKey = error ? (ERROR_KEYS[error] ?? "errors.unknown") : null;
  const title =
    report.status === "reported"
      ? isReporter
        ? t("awaiting", { organization: counterpartName })
        : t("reportedBy", { organization: counterpartName })
      : t(`${report.status}Body`);
  const Icon =
    report.status === "confirmed"
      ? CircleCheck
      : report.status === "disputed"
        ? CircleAlert
        : HandCoins;

  function closeDialog() {
    if (pending) {
      return;
    }

    setDialog(null);
    setError(null);
  }

  function submit(action: "confirm" | "dispute") {
    setError(null);

    startTransition(async () => {
      const result =
        action === "confirm"
          ? await confirmDealReportAction({ reportId: report.id, locale })
          : await disputeDealReportAction({ reportId: report.id, locale });

      if (result.ok) {
        onUpdated(result.report);
        setDialog(null);
        return;
      }

      setError(result.error);
    });
  }

  return (
    <>
      <section className="rounded-lg border border-border bg-surface-subtle p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Icon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground"
          />
          <h3 className="text-xs font-semibold text-foreground">
            {t("title")}
          </h3>
          <Badge variant={STATUS_VARIANT[report.status]}>
            {t(`status.${report.status}`)}
          </Badge>
        </div>

        <p className="mt-1.5 text-sm leading-relaxed font-medium text-foreground">
          {title}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("amount", { amount })}
        </p>
        {report.status === "confirmed" ? (
          <>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t("commission", { amount: commission })}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t("invoice", {
                status: t(`invoiceStatus.${report.invoiceStatus}`),
              })}
            </p>
          </>
        ) : null}

        {report.status === "reported" && !isReporter ? (
          canWrite ? (
            <div className="mt-3 flex flex-col gap-2">
              <Button
                type="button"
                size="sm"
                className="w-full"
                onClick={() => {
                  setError(null);
                  setDialog("confirm");
                }}
              >
                {t("confirmCta")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full"
                onClick={() => {
                  setError(null);
                  setDialog("dispute");
                }}
              >
                {t("disputeCta")}
              </Button>
            </div>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {t("readOnly")}
            </p>
          )
        ) : null}
      </section>

      <DealDialog
        open={dialog !== null}
        onClose={closeDialog}
        title={dialog === "confirm" ? t("confirmTitle") : t("disputeTitle")}
        description={
          dialog === "confirm"
            ? t("confirmBody", { organization: counterpartName, amount })
            : t("disputeBody", { organization: counterpartName })
        }
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={closeDialog}
              disabled={pending}
            >
              {t("cancel")}
            </Button>
            <Button
              type="button"
              variant={dialog === "dispute" ? "destructive" : "default"}
              onClick={() =>
                submit(dialog === "dispute" ? "dispute" : "confirm")
              }
              disabled={pending || dialog === null}
            >
              {pending
                ? t("submitting")
                : dialog === "dispute"
                  ? t("disputeCta")
                  : t("confirmCta")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("dialogHint")}
          </p>
          {errorKey ? (
            <p role="alert" className="text-sm text-danger">
              {t(errorKey)}
            </p>
          ) : null}
        </div>
      </DealDialog>
    </>
  );
}

export { DealReportPanel };
