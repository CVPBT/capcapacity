"use client";

import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { regionName } from "@/features/company/regions";
import { DealDialog } from "@/features/deals/components/deal-dialog";
import { FullTermsLink } from "@/features/deals/components/full-terms-link";
import { type ActionResult, actionError } from "@/features/deals/errors";
import type {
  IntroRequestTarget,
  ListingSummary,
} from "@/features/deals/types";

type Props = {
  target: IntroRequestTarget;
  ownListing?: ListingSummary;
  onConfirm: (message: string) => Promise<ActionResult>;
  triggerLabel?: string;
};

/**
 * Pedido de introdução a uma publicação concreta. O contrato já foi assinado
 * pela empresa; aqui só se confirma que os termos foram lidos. O alvo não
 * transporta contactos.
 */
function IntroRequestDialog({
  target,
  ownListing,
  onConfirm,
  triggerLabel,
}: Props) {
  const t = useTranslations("Deals.introductions.dialog");
  const tPublic = useTranslations("Public");
  const locale = useLocale();
  const tCommon = useTranslations("Deals.common");
  const tDeals = useTranslations("Deals");
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const termsRef = useRef<HTMLInputElement>(null);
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
    setSubmitError(null);
    setOpen(false);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = message.trim();
    const nextMessageError = trimmed ? null : t("messageRequired");
    const nextTermsError = termsAccepted ? null : t("termsAcknowledgeRequired");

    setMessageError(nextMessageError);
    setTermsError(nextTermsError);

    if (nextMessageError || nextTermsError) {
      if (nextMessageError) {
        messageRef.current?.focus();
      } else {
        termsRef.current?.focus();
      }
      return;
    }

    setPending(true);
    setSubmitError(null);

    try {
      const result = await onConfirm(trimmed);

      if (!result.ok) {
        setSubmitError(result.message);
        return;
      }

      setMessage("");
      setTermsAccepted(false);
      setMessageError(null);
      setTermsError(null);
      setSubmitError(null);
      setOpen(false);
    } catch (error) {
      setSubmitError(actionError(error, tDeals).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button type="button" size="sm" onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        {triggerLabel ?? t("title")}
      </Button>

      <DealDialog
        open={open}
        onClose={() => {
          if (!pending) {
            close();
          }
        }}
        title={t("title")}
        description={t("description", {
          organization:
            target.organization.name || tPublic("blindCompanyLabel"),
        })}
        size="lg"
        initialFocusRef={messageRef}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={close}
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
          noValidate
          onSubmit={handleSubmit}
          className="flex flex-col gap-5"
        >
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-subtle p-4">
            <div>
              <p className="label-tech">{t("listingLabel")}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Badge variant="outline">
                  {tCommon(target.listing.kind === "offer" ? "offer" : "need")}
                </Badge>
                <p className="min-w-0 text-sm font-medium text-foreground">
                  {target.listing.title}
                </p>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {[
                  target.organization.name || tPublic("blindCompanyLabel"),
                  target.organization.city,
                  target.organization.region
                    ? regionName(target.organization.region, locale)
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>

            {ownListing ? (
              <div className="border-t border-border pt-3">
                <p className="label-tech">{t("ownListingLabel")}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge variant="outline">
                    {tCommon(ownListing.kind === "offer" ? "offer" : "need")}
                  </Badge>
                  <p className="min-w-0 text-sm text-foreground">
                    {ownListing.title}
                  </p>
                </div>
              </div>
            ) : null}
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
              maxLength={1000}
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

          <div className="rounded-lg border border-border bg-surface-subtle p-4">
            <p className="text-sm leading-relaxed text-foreground">
              {t("termsReminder")}
            </p>
            <FullTermsLink className="mt-2" />
          </div>

          <div>
            <label
              htmlFor={termsId}
              className="flex items-start gap-2 text-sm text-foreground"
            >
              <input
                id={termsId}
                ref={termsRef}
                type="checkbox"
                checked={termsAccepted}
                onChange={(event) => {
                  setTermsAccepted(event.target.checked);
                  if (termsError) {
                    setTermsError(null);
                  }
                }}
                aria-required="true"
                aria-invalid={Boolean(termsError)}
                aria-describedby={termsError ? termsErrorId : undefined}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span>{t("termsAcknowledge")}</span>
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

          {submitError ? (
            <p role="alert" className="text-sm text-danger">
              {submitError}
            </p>
          ) : null}
        </form>
      </DealDialog>
    </>
  );
}

export { IntroRequestDialog };
