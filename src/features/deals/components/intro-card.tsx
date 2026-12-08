"use client";

import { CircleCheck, Clock, Lock, Mail, Phone } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ReportDealForm } from "@/features/commissions/components/report-deal-form";
import { regionName } from "@/features/company/regions";
import {
  BlindCompanyProfile,
  blindCompanyLabelKey,
} from "@/features/deals/components/blind-company-profile";
import { FullTermsLink } from "@/features/deals/components/full-terms-link";
import { type ActionResult, actionError } from "@/features/deals/errors";
import { formatDate, initials } from "@/features/deals/format";
import { toContactDetails } from "@/features/deals/presenters";
import type {
  ContactDetails,
  Introduction,
  IntroductionStatus,
  OrganizationContractSummary,
} from "@/features/deals/types";
import { FeedbackDialog } from "@/features/feedback/components/feedback-dialog";
import { trpc } from "@/lib/trpc/react";

type BadgeVariant =
  | "neutral"
  | "outline"
  | "success"
  | "warning"
  | "danger"
  | "accent";

const INTRODUCTION_STATUS_VARIANTS: Record<IntroductionStatus, BadgeVariant> = {
  requested: "warning",
  accepted: "success",
  declined: "danger",
  expired: "neutral",
};

type Props = {
  introduction: Introduction;
  viewerOrganizationId: string;
  onAccept: (id: string) => Promise<ActionResult>;
  onDecline: (id: string) => Promise<ActionResult>;
  onFeedbackSubmitted: (introductionId: string) => void;
};

function IntroCard({
  introduction,
  viewerOrganizationId,
  onAccept,
  onDecline,
  onFeedbackSubmitted,
}: Props) {
  const t = useTranslations("Deals");
  const tIntroductions = useTranslations("Deals.introductions");
  const tBlind = useTranslations("Deals.blindProfile");
  const tFeedback = useTranslations("Feedback");
  const locale = useLocale();
  const titleId = useId();
  const [acceptPending, setAcceptPending] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [declinePending, setDeclinePending] = useState(false);
  const [declineError, setDeclineError] = useState<string | null>(null);
  const isViewerFrom =
    introduction.fromOrganization.id === viewerOrganizationId;
  const counterpart = isViewerFrom
    ? introduction.toOrganization
    : introduction.fromOrganization;
  // Received requests stay blind until accepted. Sent requests and accepted
  // introductions already know the counterpart identity.
  const isBlind =
    introduction.direction === "inbox" && introduction.status !== "accepted";
  const counterpartName = isBlind
    ? tBlind(
        blindCompanyLabelKey(introduction.counterpartBlind?.sector ?? null),
      )
    : counterpart.name;
  const fromOrganizationName =
    isBlind && !isViewerFrom
      ? counterpartName
      : introduction.fromOrganization.name;
  const toOrganizationName =
    isBlind && isViewerFrom
      ? counterpartName
      : introduction.toOrganization.name;
  const canRespond =
    introduction.direction === "inbox" && introduction.status === "requested";
  const listingKind = introduction.listing?.kind;
  const listingTitle = introduction.listing?.title;

  async function acceptIntroduction() {
    setAcceptPending(true);
    setAcceptError(null);

    try {
      const result = await onAccept(introduction.id);

      if (!result.ok) {
        setAcceptError(result.message);
      }
    } catch (error) {
      setAcceptError(actionError(error, t).message);
    } finally {
      setAcceptPending(false);
    }
  }

  async function declineIntroduction() {
    setDeclinePending(true);
    setDeclineError(null);

    try {
      const result = await onDecline(introduction.id);

      if (!result.ok) {
        setDeclineError(result.message);
      }
    } catch (error) {
      setDeclineError(actionError(error, t).message);
    } finally {
      setDeclinePending(false);
    }
  }

  return (
    <li className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6">
      <article
        aria-labelledby={titleId}
        className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_15rem] lg:items-start lg:gap-10"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {listingKind ? (
              <Badge variant="outline">
                {t(listingKind === "offer" ? "common.offer" : "common.need")}
              </Badge>
            ) : null}
            <Badge variant={INTRODUCTION_STATUS_VARIANTS[introduction.status]}>
              {introduction.status === "accepted"
                ? tIntroductions("inContact")
                : t(`status.introduction.${introduction.status}`)}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {t(
                isViewerFrom
                  ? "introductions.toLabel"
                  : "introductions.fromLabel",
                { organization: counterpartName },
              )}
            </span>
          </div>

          <h2
            id={titleId}
            className="mt-2.5 text-xl leading-snug font-semibold tracking-[-0.015em] text-balance"
          >
            {listingTitle ?? tIntroductions("listingUnavailable")}
          </h2>

          {introduction.message ? (
            <blockquote className="mt-3 border-l-2 border-accent pl-3 text-sm leading-relaxed text-muted-foreground">
              {introduction.message}
            </blockquote>
          ) : null}

          {introduction.messageHidden ? (
            <p className="mt-3 flex items-start gap-2 rounded-lg border border-dashed border-border-strong bg-surface-subtle p-3 text-xs leading-relaxed text-muted-foreground">
              <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              {tIntroductions("messageHiddenBody")}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap gap-x-7 gap-y-2 border-t border-border pt-3 text-xs">
            <p className="text-muted-foreground">
              {t("introductions.requestedOn", {
                date: formatDate(introduction.createdAt, locale),
              })}
            </p>

            {introduction.requestedBy ? (
              <p className="font-medium text-foreground">
                {t("introductions.requestedBy", {
                  name: introduction.requestedBy.name,
                })}
              </p>
            ) : null}

            {introduction.status === "requested" ? (
              <p className="text-muted-foreground">
                {t("introductions.expiresOn", {
                  date: formatDate(introduction.expiresAt, locale),
                })}
              </p>
            ) : null}

            {introduction.status === "expired" ? (
              <p className="text-muted-foreground">
                {t("introductions.expiredOn", {
                  date: formatDate(introduction.expiresAt, locale),
                })}
              </p>
            ) : null}
          </div>

          <section className="mt-4 border-t border-border pt-3">
            <h3 className="label-tech">{t("introductions.termsTitle")}</h3>
            <ul className="mt-2 flex flex-col gap-1.5 text-xs">
              <ContractState
                organizationName={fromOrganizationName}
                contract={introduction.fromOrganizationContract}
              />
              <ContractState
                organizationName={toOrganizationName}
                contract={introduction.toOrganizationContract}
              />
            </ul>
            <FullTermsLink className="mt-3" />
          </section>
        </div>

        <div className="flex flex-col gap-4 border-t border-border pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
          <div className="flex items-center gap-2.5">
            {isBlind ? (
              <span
                aria-hidden="true"
                className="grid size-9 shrink-0 place-items-center rounded-sm border border-border-strong bg-surface-subtle text-muted-foreground"
              >
                <Lock className="size-3.5" />
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="grid size-9 shrink-0 place-items-center rounded-sm bg-primary text-[0.6875rem] font-semibold text-primary-foreground"
              >
                {initials(counterpart.name)}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{counterpartName}</p>
              {!isBlind && (counterpart.city || counterpart.region) ? (
                <p className="text-xs text-muted-foreground">
                  {[
                    counterpart.city,
                    counterpart.region
                      ? regionName(counterpart.region, locale)
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : null}
            </div>
          </div>

          {isBlind && introduction.counterpartBlind ? (
            <BlindCompanyProfile profile={introduction.counterpartBlind} />
          ) : null}

          {introduction.status === "accepted" ||
          introduction.status === "requested" ? (
            <IntroContact introduction={introduction} />
          ) : null}

          {introduction.status === "accepted" &&
          introduction.contactRevealedAt ? (
            <>
              <ReportDealForm
                introductionId={introduction.id}
                counterpartName={counterpartName}
              />
              {introduction.viewerFeedbackSubmitted ? (
                <p className="flex items-center gap-1.5 rounded-lg border border-success/25 bg-success-subtle p-3 text-xs font-semibold text-success">
                  <CircleCheck aria-hidden="true" className="size-3.5" />
                  {tFeedback("card.sent")}
                </p>
              ) : (
                <FeedbackDialog
                  introductionId={introduction.id}
                  counterpartName={counterpartName}
                  onSubmitted={() => onFeedbackSubmitted(introduction.id)}
                />
              )}
            </>
          ) : null}

          <div className="flex flex-col gap-2">
            {canRespond ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  className="w-full"
                  aria-label={t("introductions.acceptLabel", {
                    organization: counterpartName,
                  })}
                  onClick={() => void acceptIntroduction()}
                  disabled={acceptPending}
                >
                  {t("introductions.accept")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full"
                  aria-label={t("introductions.declineLabel", {
                    organization: counterpartName,
                  })}
                  onClick={() => void declineIntroduction()}
                  disabled={declinePending}
                >
                  {t("introductions.decline")}
                </Button>
                {acceptError ? (
                  <p role="alert" className="text-xs text-danger">
                    {acceptError}
                  </p>
                ) : null}
                {declineError ? (
                  <p role="alert" className="text-xs text-danger">
                    {declineError}
                  </p>
                ) : null}
              </>
            ) : null}

            {introduction.status === "requested" &&
            introduction.direction === "outbox" ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock aria-hidden="true" className="size-3.5" />
                {t("introductions.awaitingResponse")}
              </p>
            ) : null}
          </div>
        </div>
      </article>
    </li>
  );
}

function IntroContact({ introduction }: { introduction: Introduction }) {
  const t = useTranslations("Deals.introductions");
  const locale = useLocale();
  const isAccepted = introduction.status === "accepted";
  const bothContractsSigned = Boolean(
    introduction.fromOrganizationContract &&
      introduction.toOrganizationContract,
  );
  const query = trpc.intro.get.useQuery(
    { id: introduction.id },
    { enabled: isAccepted && bothContractsSigned && !introduction.contact },
  );
  const contact: ContactDetails | null =
    introduction.contact ?? toContactDetails(query.data?.contact);
  const revealedAtValue =
    introduction.contactRevealedAt ?? query.data?.contactRevealedAt ?? null;
  const revealedAt =
    revealedAtValue instanceof Date
      ? revealedAtValue.toISOString()
      : revealedAtValue;

  if (!isAccepted || !bothContractsSigned) {
    return (
      <div className="rounded-lg border border-dashed border-border-strong bg-surface-subtle p-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Lock aria-hidden="true" className="size-3.5" />
          {t("contactHiddenTitle")}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {t("contactHiddenBody")}
        </p>
      </div>
    );
  }

  if (query.isPending && !introduction.contact) {
    return (
      <p className="text-xs text-muted-foreground">{t("contactLoading")}</p>
    );
  }

  if (!contact) {
    return (
      <div className="rounded-lg border border-dashed border-border-strong bg-surface-subtle p-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Lock aria-hidden="true" className="size-3.5" />
          {t("contactUnavailableTitle")}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {t("contactUnavailableBody")}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-success/25 bg-success-subtle p-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
        <CircleCheck aria-hidden="true" className="size-3.5" />
        {t("contactRevealedTitle")}
      </p>
      <address className="mt-1.5 flex flex-col gap-1 text-sm not-italic">
        {contact.name ? <p className="font-medium">{contact.name}</p> : null}
        {contact.email ? (
          <a
            href={`mailto:${contact.email}`}
            className="inline-flex items-center gap-1.5 break-all text-xs text-foreground underline-offset-4 hover:text-primary hover:underline"
          >
            <Mail aria-hidden="true" className="size-3 shrink-0" />
            {contact.email}
          </a>
        ) : null}
        {contact.phone ? (
          <a
            href={`tel:${contact.phone.replace(/\s+/g, "")}`}
            className="inline-flex items-center gap-1.5 text-xs text-foreground underline-offset-4 hover:text-primary hover:underline"
          >
            <Phone aria-hidden="true" className="size-3 shrink-0" />
            {contact.phone}
          </a>
        ) : null}
      </address>
      {revealedAt ? (
        <p className="mt-2 text-[0.6875rem] text-success">
          {t("contactRevealedOn", {
            date: formatDate(revealedAt, locale),
          })}
        </p>
      ) : null}
    </div>
  );
}

function ContractState({
  organizationName,
  contract,
}: {
  organizationName: string;
  contract: OrganizationContractSummary | null;
}) {
  const t = useTranslations("Deals.introductions");
  const locale = useLocale();

  if (contract) {
    return (
      <li className="flex items-start gap-1.5 text-muted-foreground">
        <CircleCheck
          aria-hidden="true"
          className="mt-0.5 size-3.5 shrink-0 text-success"
        />
        <span>
          {t("contractSignedOn", {
            date: formatDate(contract.acceptedAt, locale),
          })}
          <span className="text-muted-foreground/80">
            {" · "}
            {organizationName}
          </span>
        </span>
      </li>
    );
  }

  return (
    <li className="flex items-start gap-1.5 text-muted-foreground">
      <Clock
        aria-hidden="true"
        className="mt-0.5 size-3.5 shrink-0 text-warning"
      />
      <span>{t("contractPendingBy", { organization: organizationName })}</span>
    </li>
  );
}

export { IntroCard };
