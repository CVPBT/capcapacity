"use client";

import { CircleCheck, HandCoins } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  type ReportDealActionState,
  reportDealAction,
} from "@/features/commissions/actions";
import { DealDialog } from "@/features/deals/components/deal-dialog";
import type { IntroductionReport } from "@/features/deals/types";

type Props = {
  introductionId: string;
  counterpartName: string;
  /** Abre o diálogo imediatamente (útil em páginas dedicadas). */
  defaultOpen?: boolean;
  className?: string;
  /** Atualiza o cartão sem esperar por um reload da página. */
  onReported?: (report: IntroductionReport) => void;
};

const INITIAL_STATE: ReportDealActionState = {
  status: "idle",
  error: null,
  reportId: null,
  report: null,
};

function todayInLisbon(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

const ERROR_KEYS: Record<string, string> = {
  CONTRACT_REQUIRED: "errors.contractRequired",
  DEAL_REPORT_EXISTS: "errors.duplicate",
  DEAL_REPORT_INVALID_AMOUNT: "errors.invalidAmount",
  DEAL_REPORT_INVALID_CURRENCY: "errors.invalidCurrency",
  DEAL_REPORT_INVALID_DATE: "errors.invalidDate",
  DEAL_REPORT_NOT_FOUND: "errors.notFound",
  DEAL_REPORT_NOTES_TOO_LONG: "errors.notesTooLong",
  DEAL_REPORT_SELF_ORGANIZATION: "errors.self",
  FORBIDDEN: "errors.forbidden",
  INTRODUCTION_NOT_ACCEPTED: "errors.notAccepted",
  UNAUTHORIZED: "errors.unauthorized",
  UNKNOWN: "errors.unknown",
};

/**
 * Declaração de um negócio fechado a partir de uma introdução aceite. O
 * formulário vive num diálogo para não competir com o cartão nem com o
 * feedback; a autorização e o cálculo da comissão ficam no servidor.
 */
function ReportDealForm({
  introductionId,
  counterpartName,
  defaultOpen = false,
  className,
  onReported,
}: Props) {
  const t = useTranslations("Commissions.report");
  const locale = useLocale();
  const [open, setOpen] = useState(defaultOpen);
  const [state, formAction, pending] = useActionState<
    ReportDealActionState,
    FormData
  >(reportDealAction, INITIAL_STATE);
  const reportedRef = useRef(false);
  const formId = useId();
  const amountId = useId();
  const amountHintId = useId();
  const currencyId = useId();
  const closedAtId = useId();
  const notesId = useId();
  const errorId = useId();
  const errorKey = state.error
    ? (ERROR_KEYS[state.error] ?? "errors.unknown")
    : null;

  useEffect(() => {
    if (state.status === "success" && state.report && !reportedRef.current) {
      reportedRef.current = true;
      onReported?.(state.report);
    }
  }, [onReported, state.report, state.status]);

  if (state.status === "success") {
    return (
      <Alert
        variant="info"
        title={t("successTitle")}
        className={className}
        role="status"
      >
        <p className="flex items-start gap-2">
          <CircleCheck
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-success"
          />
          {t("successBody", { organization: counterpartName })}
        </p>
      </Alert>
    );
  }

  return (
    <>
      <div className={className}>
        <Button
          type="button"
          size="sm"
          className="w-full"
          aria-expanded={open}
          aria-controls={formId}
          onClick={() => setOpen(true)}
        >
          <HandCoins aria-hidden="true" />
          {t("openCta")}
        </Button>
      </div>

      <DealDialog
        open={open}
        onClose={() => {
          if (!pending) {
            setOpen(false);
          }
        }}
        title={t("title")}
        description={t("description", { organization: counterpartName })}
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" form={formId} disabled={pending}>
              {pending ? t("submitting") : t("submit")}
            </Button>
          </>
        }
      >
        <form
          id={formId}
          action={formAction}
          className="flex flex-col gap-4"
          aria-describedby={errorKey ? errorId : undefined}
        >
          <input type="hidden" name="introductionId" value={introductionId} />
          <input type="hidden" name="locale" value={locale} />

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor={amountId}>{t("amountLabel")}</Label>
              <Input
                id={amountId}
                name="amount"
                inputMode="decimal"
                autoComplete="off"
                required
                min="0.01"
                step="0.01"
                placeholder="10000.00"
                aria-describedby={amountHintId}
                aria-invalid={errorKey === "errors.invalidAmount" || undefined}
              />
              <p id={amountHintId} className="text-xs text-muted-foreground">
                {t("amountHint")}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor={currencyId}>{t("currencyLabel")}</Label>
              <Input
                id={currencyId}
                name="currency"
                value="EUR"
                readOnly
                aria-readonly="true"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={closedAtId}>{t("closedAtLabel")}</Label>
            <Input
              id={closedAtId}
              name="closedAt"
              type="date"
              required
              defaultValue={todayInLisbon()}
              aria-invalid={errorKey === "errors.invalidDate" || undefined}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={notesId}>{t("notesLabel")}</Label>
            <Textarea
              id={notesId}
              name="notes"
              maxLength={2000}
              rows={3}
              placeholder={t("notesPlaceholder")}
              aria-describedby={`${notesId}-hint`}
            />
            <p id={`${notesId}-hint`} className="text-xs text-muted-foreground">
              {t("notesHint")}
            </p>
          </div>

          <div className="flex flex-col gap-1.5 rounded-md border border-border bg-surface-subtle px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            <p>{t("policyHint")}</p>
            <p className="border-t border-border pt-1.5">{t("reviewNote")}</p>
          </div>

          {errorKey ? (
            <p id={errorId} role="alert" className="text-xs text-danger">
              {t(errorKey)}
            </p>
          ) : null}
        </form>
      </DealDialog>
    </>
  );
}

export { ReportDealForm };
