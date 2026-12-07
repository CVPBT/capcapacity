"use client";

import { Check, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DealDialog } from "@/features/deals/components/deal-dialog";
import { formatMoney, formatPercent } from "@/features/deals/format";
import type {
  CommissionPolicy,
  IntroRequestTarget,
} from "@/features/deals/types";

type Props = {
  target: IntroRequestTarget;
  policy: CommissionPolicy;
  onConfirm: (message: string) => void;
};

function IntroRequestDialog({ target, policy, onConfirm }: Props) {
  const t = useTranslations("Deals.introductions.dialog");
  const tKind = useTranslations("Deals.common");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [termsError, setTermsError] = useState<string | null>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const formId = useId();
  const messageId = useId();
  const messageHintId = useId();
  const messageErrorId = useId();
  const termsId = useId();
  const termsErrorId = useId();

  function close() {
    setTermsAccepted(false);
    setMessageError(null);
    setTermsError(null);
    setOpen(false);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = message.trim();
    const nextMessageError = trimmed ? null : t("messageRequired");
    const nextTermsError = termsAccepted ? null : t("termsRequired");

    setMessageError(nextMessageError);
    setTermsError(nextTermsError);

    if (nextMessageError || nextTermsError) {
      return;
    }

    onConfirm(trimmed);
    setMessage("");
    setTermsAccepted(false);
    setMessageError(null);
    setTermsError(null);
    setOpen(false);
  }

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        {t("title")}
      </Button>

      <DealDialog
        open={open}
        onClose={close}
        title={t("title")}
        description={t("description", {
          organization: target.organization.name,
        })}
        size="lg"
        initialFocusRef={messageRef}
        footer={
          <>
            <Button type="button" variant="outline" onClick={close}>
              {t("cancel")}
            </Button>
            <Button type="submit" form={formId}>
              {t("submit")}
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
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-subtle p-4">
            <p className="label-tech">{t("listingLabel")}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">
                {tKind(target.listing.kind === "offer" ? "offer" : "need")}
              </Badge>
              <p className="min-w-0 text-sm font-medium text-foreground">
                {target.listing.title}
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              {target.organization.name}
              {target.organization.location
                ? ` · ${target.organization.location}`
                : null}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={messageId} className="label-tech">
              {t("messageLabel")}
            </label>
            <Textarea
              id={messageId}
              ref={messageRef}
              value={message}
              onChange={(event) => {
                setMessage(event.target.value);
                if (messageError) {
                  setMessageError(null);
                }
              }}
              placeholder={t("messagePlaceholder")}
              aria-required="true"
              aria-invalid={Boolean(messageError)}
              aria-describedby={
                messageError
                  ? `${messageHintId} ${messageErrorId}`
                  : messageHintId
              }
              className="min-h-28"
            />
            <p id={messageHintId} className="text-xs text-muted-foreground">
              {t("messageHint")}
            </p>
            {messageError ? (
              <p
                id={messageErrorId}
                role="alert"
                className="text-xs text-danger"
              >
                {messageError}
              </p>
            ) : null}
          </div>

          <section
            aria-labelledby={`${termsId}-title`}
            className="flex flex-col gap-3 rounded-lg border border-border p-4"
          >
            <h3 id={`${termsId}-title`} className="text-sm font-semibold">
              {t("termsTitle")}
            </h3>
            <ul className="flex flex-col gap-2.5">
              {[
                t("termCommission", {
                  rate: formatPercent(policy.rate, locale),
                  minimum: formatMoney(policy.minimum, "EUR", locale),
                  maximum: formatMoney(policy.maximum, "EUR", locale),
                }),
                t("termNonCircumvention", {
                  months: policy.nonCircumventionMonths,
                }),
                t("termPayment"),
                t("termContacts"),
              ].map((term) => (
                <li
                  key={term}
                  className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground"
                >
                  <Check
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-success"
                    strokeWidth={1.75}
                  />
                  <span>{term}</span>
                </li>
              ))}
            </ul>

            <div className="border-t border-border pt-3">
              <label
                htmlFor={termsId}
                className="flex items-start gap-2 text-sm text-foreground"
              >
                <input
                  id={termsId}
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(event) => {
                    setTermsAccepted(event.target.checked);
                    if (termsError) {
                      setTermsError(null);
                    }
                  }}
                  aria-invalid={Boolean(termsError)}
                  aria-required="true"
                  aria-describedby={termsError ? termsErrorId : undefined}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                />
                <span>{t("acceptTerms")}</span>
              </label>
              {termsError ? (
                <p
                  id={termsErrorId}
                  role="alert"
                  className="mt-1.5 pl-6 text-xs text-danger"
                >
                  {termsError}
                </p>
              ) : null}
            </div>
          </section>
        </form>
      </DealDialog>
    </>
  );
}

export { IntroRequestDialog };
