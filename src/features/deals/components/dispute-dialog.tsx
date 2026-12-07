"use client";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DealDialog } from "@/features/deals/components/deal-dialog";

type Props = {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
};

function DisputeDialog({ open, onClose, onConfirm }: Props) {
  const t = useTranslations("Deals.deal.dispute");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const formId = useId();
  const reasonId = useId();
  const hintId = useId();
  const errorId = useId();

  function close() {
    setError(null);
    onClose();
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = reason.trim();

    if (!trimmed) {
      setError(t("reasonRequired"));
      reasonRef.current?.focus();
      return;
    }

    onConfirm(trimmed);
    setReason("");
    setError(null);
  }

  return (
    <DealDialog
      open={open}
      onClose={close}
      title={t("title")}
      description={t("description")}
      initialFocusRef={reasonRef}
      footer={
        <>
          <Button type="button" variant="outline" onClick={close}>
            {t("cancel")}
          </Button>
          <Button type="submit" form={formId} variant="destructive">
            {t("confirm")}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={handleSubmit}
        className="flex flex-col gap-1.5"
      >
        <label htmlFor={reasonId} className="label-tech">
          {t("reasonLabel")}
        </label>
        <Textarea
          id={reasonId}
          ref={reasonRef}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            if (error) {
              setError(null);
            }
          }}
          placeholder={t("reasonPlaceholder")}
          aria-required="true"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
          className="min-h-32"
        />
        <p id={hintId} className="text-xs text-muted-foreground">
          {t("reasonHint")}
        </p>
        {error ? (
          <p id={errorId} role="alert" className="text-xs text-danger">
            {error}
          </p>
        ) : null}
      </form>
    </DealDialog>
  );
}

export { DisputeDialog };
