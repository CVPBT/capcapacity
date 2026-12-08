"use client";

import { CircleCheck, HandCoins } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  type ReportDealActionState,
  reportDealAction,
} from "@/features/commissions/actions";

type Props = {
  introductionId: string;
  counterpartName: string;
  /** Abre o formulário imediatamente (útil em páginas dedicadas). */
  defaultOpen?: boolean;
  className?: string;
};

const INITIAL_STATE: ReportDealActionState = {
  status: "idle",
  error: null,
  reportId: null,
};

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
 * Formulário para a empresa declarar um negócio fechado a partir de uma
 * introdução aceite. A integração deve passá-lo o `introduction.id` e o nome
 * da contraparte; a autorização e o cálculo da comissão ficam no servidor.
 */
function ReportDealForm({
  introductionId,
  counterpartName,
  defaultOpen = false,
  className,
}: Props) {
  const t = useTranslations("Commissions.report");
  const locale = useLocale();
  const [open, setOpen] = useState(defaultOpen);
  const [state, formAction, pending] = useActionState<
    ReportDealActionState,
    FormData
  >(reportDealAction, INITIAL_STATE);
  const panelId = useId();
  const amountId = useId();
  const amountHintId = useId();
  const currencyId = useId();
  const closedAtId = useId();
  const notesId = useId();
  const errorId = useId();
  const errorKey = state.error
    ? (ERROR_KEYS[state.error] ?? "errors.unknown")
    : null;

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

  if (!open) {
    return (
      <div className={className}>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-full"
          aria-expanded={false}
          aria-controls={panelId}
          onClick={() => setOpen(true)}
        >
          <HandCoins aria-hidden="true" />
          {t("openCta")}
        </Button>
      </div>
    );
  }

  return (
    <form
      id={panelId}
      action={formAction}
      className={`flex flex-col gap-4 rounded-lg border border-border bg-surface-subtle p-4 ${className ?? ""}`}
      aria-describedby={errorKey ? errorId : undefined}
    >
      <input type="hidden" name="introductionId" value={introductionId} />
      <input type="hidden" name="locale" value={locale} />

      <div className="flex flex-col gap-1">
        <h3 className="font-heading text-sm font-semibold text-foreground">
          {t("title")}
        </h3>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("description", { organization: counterpartName })}
        </p>
      </div>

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
          <Select id={currencyId} name="currency" defaultValue="EUR">
            <option value="EUR">EUR</option>
            <option value="USD">USD</option>
            <option value="GBP">GBP</option>
            <option value="CHF">CHF</option>
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={closedAtId}>{t("closedAtLabel")}</Label>
        <Input
          id={closedAtId}
          name="closedAt"
          type="date"
          required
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

      <p className="rounded-md border border-border bg-surface px-3 py-2 text-xs leading-relaxed text-muted-foreground">
        {t("policyHint")}
      </p>

      {errorKey ? (
        <p id={errorId} role="alert" className="text-xs text-danger">
          {t(errorKey)}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? t("submitting") : t("submit")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() => setOpen(false)}
        >
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}

export { ReportDealForm };
