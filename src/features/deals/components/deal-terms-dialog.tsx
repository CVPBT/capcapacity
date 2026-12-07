"use client";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DealDialog } from "@/features/deals/components/deal-dialog";
import { TermsSummary } from "@/features/deals/components/terms-summary";
import { type ActionResult, actionError } from "@/features/deals/errors";
import type { DealTerms } from "@/features/deals/types";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  confirmLabel: string;
  terms: DealTerms;
  onConfirm: () => Promise<ActionResult>;
};

/**
 * Diálogo de aceitação explícita dos termos. Envia apenas depois do
 * checkbox; a versão exibida é a devolvida por `intro.terms`.
 */
function DealTermsDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  terms,
  onConfirm,
}: Props) {
  const t = useTranslations("Deals");
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const checkboxRef = useRef<HTMLInputElement>(null);
  const formId = useId();
  const checkboxId = useId();
  const errorId = useId();

  function close() {
    setAccepted(false);
    setError(null);
    onClose();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!accepted) {
      setError(t("terms.required"));
      checkboxRef.current?.focus();
      return;
    }

    setPending(true);
    setError(null);

    try {
      const result = await onConfirm();

      if (!result.ok) {
        setError(result.message);
        return;
      }

      setAccepted(false);
      onClose();
    } catch (submitError) {
      setError(actionError(submitError, t).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <DealDialog
      open={open}
      onClose={close}
      title={title}
      description={description}
      size="lg"
      initialFocusRef={checkboxRef}
      footer={
        <>
          <Button type="button" variant="outline" onClick={close}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form={formId} disabled={pending}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={handleSubmit}
        className="flex flex-col gap-5"
      >
        <TermsSummary terms={terms} />

        <div>
          <label
            htmlFor={checkboxId}
            className="flex items-start gap-2 text-sm text-foreground"
          >
            <input
              id={checkboxId}
              ref={checkboxRef}
              type="checkbox"
              checked={accepted}
              onChange={(event) => {
                setAccepted(event.target.checked);
                if (error) {
                  setError(null);
                }
              }}
              aria-required="true"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
              className="mt-0.5 size-4 shrink-0 accent-primary"
            />
            <span>{t("terms.accept")}</span>
          </label>
          {error ? (
            <p
              id={errorId}
              role="alert"
              className="mt-1.5 pl-6 text-xs text-danger"
            >
              {error}
            </p>
          ) : null}
        </div>
      </form>
    </DealDialog>
  );
}

export { DealTermsDialog };
