"use client";

import { cn } from "cn";
import {
  ArrowUpRight,
  CircleCheck,
  Clock,
  Lock,
  Mail,
  Phone,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { CreateDealDialog } from "@/features/deals/components/create-deal-dialog";
import { DealTermsDialog } from "@/features/deals/components/deal-terms-dialog";
import { FullTermsLink } from "@/features/deals/components/full-terms-link";
import { type ActionResult, actionError } from "@/features/deals/errors";
import { formatDate, initials } from "@/features/deals/format";
import { toContactDetails } from "@/features/deals/presenters";
import type {
  ContactDetails,
  DealTerms,
  Introduction,
  IntroductionStatus,
} from "@/features/deals/types";
import { Link } from "@/i18n/navigation";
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
  terms: DealTerms;
  onAccept: (id: string) => Promise<ActionResult>;
  onDecline: (id: string) => Promise<ActionResult>;
};

function IntroCard({
  introduction,
  viewerOrganizationId,
  terms,
  onAccept,
  onDecline,
}: Props) {
  const t = useTranslations("Deals");
  const tIntroductions = useTranslations("Deals.introductions");
  const locale = useLocale();
  const titleId = useId();
  const [acceptOpen, setAcceptOpen] = useState(false);
  const [declinePending, setDeclinePending] = useState(false);
  const [declineError, setDeclineError] = useState<string | null>(null);
  const isViewerFrom =
    introduction.fromOrganization.id === viewerOrganizationId;
  const counterpart = isViewerFrom
    ? introduction.toOrganization
    : introduction.fromOrganization;
  const canRespond =
    introduction.direction === "inbox" && introduction.status === "requested";
  const showDealLink =
    introduction.status === "accepted" && introduction.dealId !== null;
  const listingKind = introduction.listing?.kind;
  const listingTitle = introduction.listing?.title;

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
              {t(`status.introduction.${introduction.status}`)}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {t(
                isViewerFrom
                  ? "introductions.toLabel"
                  : "introductions.fromLabel",
                { organization: counterpart.name },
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
              <TermState
                organizationName={introduction.fromOrganization.name}
                acceptedAt={introduction.fromTermsAcceptedAt}
              />
              <TermState
                organizationName={introduction.toOrganization.name}
                acceptedAt={introduction.toTermsAcceptedAt}
              />
            </ul>
            <FullTermsLink className="mt-3" />
          </section>
        </div>

        <div className="flex flex-col gap-4 border-t border-border pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-sm bg-primary text-[0.6875rem] font-semibold text-primary-foreground"
            >
              {initials(counterpart.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{counterpart.name}</p>
              {counterpart.location ? (
                <p className="text-xs text-muted-foreground">
                  {counterpart.location}
                </p>
              ) : null}
            </div>
          </div>

          {introduction.status === "accepted" ||
          introduction.status === "requested" ? (
            <IntroContact introduction={introduction} />
          ) : null}

          <div className="flex flex-col gap-2">
            {canRespond ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  className="w-full"
                  aria-label={t("introductions.acceptLabel", {
                    organization: introduction.fromOrganization.name,
                  })}
                  onClick={() => setAcceptOpen(true)}
                >
                  {t("introductions.accept")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full"
                  aria-label={t("introductions.declineLabel", {
                    organization: introduction.fromOrganization.name,
                  })}
                  onClick={() => void declineIntroduction()}
                  disabled={declinePending}
                >
                  {t("introductions.decline")}
                </Button>
                {declineError ? (
                  <p role="alert" className="text-xs text-danger">
                    {declineError}
                  </p>
                ) : null}
              </>
            ) : null}

            {showDealLink && introduction.dealId ? (
              <Link
                href={`/deals/${introduction.dealId}`}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "w-full",
                )}
              >
                {t("common.viewDeal")}
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            ) : null}

            {introduction.status === "accepted" && !introduction.dealId ? (
              <div className="flex flex-col gap-2.5 rounded-lg border border-dashed border-border-strong bg-surface-subtle p-3">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t("introductions.noDealYet")}
                </p>
                <CreateDealDialog introduction={introduction} terms={terms} />
              </div>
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

      <DealTermsDialog
        open={acceptOpen}
        onClose={() => setAcceptOpen(false)}
        title={tIntroductions("acceptDialogTitle", {
          organization: introduction.fromOrganization.name,
        })}
        description={tIntroductions("acceptDialogDescription")}
        confirmLabel={t("introductions.accept")}
        terms={terms}
        onConfirm={() => onAccept(introduction.id)}
      />
    </li>
  );
}

function IntroContact({ introduction }: { introduction: Introduction }) {
  const t = useTranslations("Deals.introductions");
  const locale = useLocale();
  const revealed =
    introduction.status === "accepted" &&
    introduction.contactRevealedAt !== null;
  const query = trpc.intro.get.useQuery(
    { id: introduction.id },
    { enabled: revealed && !introduction.contact },
  );
  const contact: ContactDetails | null =
    introduction.contact ?? toContactDetails(query.data?.contact);

  if (!revealed) {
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
      {introduction.contactRevealedAt ? (
        <p className="mt-2 text-[0.6875rem] text-success">
          {t("contactRevealedOn", {
            date: formatDate(introduction.contactRevealedAt, locale),
          })}
        </p>
      ) : null}
    </div>
  );
}

function TermState({
  organizationName,
  acceptedAt,
}: {
  organizationName: string;
  acceptedAt: string | null;
}) {
  const t = useTranslations("Deals.introductions");
  const locale = useLocale();

  if (acceptedAt) {
    return (
      <li className="flex items-start gap-1.5 text-muted-foreground">
        <CircleCheck
          aria-hidden="true"
          className="mt-0.5 size-3.5 shrink-0 text-success"
        />
        <span>
          {t("termsAcceptedBy", { organization: organizationName })}
          <span className="text-muted-foreground/80">
            {" · "}
            {formatDate(acceptedAt, locale)}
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
      <span>{t("termsPendingBy", { organization: organizationName })}</span>
    </li>
  );
}

export { IntroCard };
