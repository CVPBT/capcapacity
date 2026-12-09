"use client";

import {
  Building2,
  CircleCheck,
  Clock,
  Lock,
  Mail,
  Phone,
  Radar,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { DealReportPanel } from "@/features/commissions/components/deal-report-panel";
import { ReportDealForm } from "@/features/commissions/components/report-deal-form";
import { countryName } from "@/features/company/countries";
import { regionName } from "@/features/company/regions";
import { DealDialog } from "@/features/deals/components/deal-dialog";
import { FullTermsLink } from "@/features/deals/components/full-terms-link";
import { type ActionResult, actionError } from "@/features/deals/errors";
import {
  formatDate,
  formatRelativeDays,
  initials,
} from "@/features/deals/format";
import { toContactDetails } from "@/features/deals/presenters";
import type {
  ContactDetails,
  Introduction,
  IntroductionReport,
  IntroductionStatus,
  OrganizationContractSummary,
} from "@/features/deals/types";
import { FeedbackDialog } from "@/features/feedback/components/feedback-dialog";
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
  cancelled: "neutral",
};

type Props = {
  introduction: Introduction;
  viewerOrganizationId: string;
  canWrite: boolean;
  onAccept: (id: string) => Promise<ActionResult>;
  onDecline: (id: string) => Promise<ActionResult>;
  onCancel: (id: string) => Promise<ActionResult>;
  onFeedbackSubmitted: (introductionId: string) => void;
  onReportUpdated: (introductionId: string, report: IntroductionReport) => void;
};

function IntroCard({
  introduction,
  viewerOrganizationId,
  canWrite,
  onAccept,
  onDecline,
  onCancel,
  onFeedbackSubmitted,
  onReportUpdated,
}: Props) {
  const t = useTranslations("Deals");
  const tIntroductions = useTranslations("Deals.introductions");
  const tPublic = useTranslations("Public");
  const tFeedback = useTranslations("Feedback");
  const locale = useLocale();
  const titleId = useId();
  const [acceptPending, setAcceptPending] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [declinePending, setDeclinePending] = useState(false);
  const [declineError, setDeclineError] = useState<string | null>(null);
  const [cancelPending, setCancelPending] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    "accept" | "decline" | "cancel" | null
  >(null);
  const isViewerFrom =
    introduction.fromOrganization.id === viewerOrganizationId;
  const counterpart = isViewerFrom
    ? introduction.toOrganization
    : introduction.fromOrganization;
  // A contraparte fica cega em ambas as direções até à aceitação. O pedido
  // enviado conta como a aprovação do requerente; a identidade só aparece
  // quando o destinatário aceita e mantém-se visível se o negócio for
  // cancelado.
  const isBlind =
    introduction.status !== "accepted" && introduction.status !== "cancelled";
  const blindProfile = introduction.counterpartBlind;
  const blindCountry = blindProfile?.country
    ? countryName(blindProfile.country, locale)
    : null;
  const blindCertifications = blindProfile?.certifications ?? [];
  const counterpartName = isBlind
    ? tPublic("blindCompanyLabel")
    : counterpart.name;
  const fromOrganizationName =
    isBlind && !isViewerFrom
      ? counterpartName
      : introduction.fromOrganization.name;
  const toOrganizationName =
    isBlind && isViewerFrom
      ? counterpartName
      : introduction.toOrganization.name;
  const isInbox = introduction.direction === "inbox";
  const requesterListing = introduction.requesterListing;
  const requesterHeadline =
    isInbox && requesterListing?.title
      ? {
          kind: requesterListing.kind,
          id: requesterListing.id,
          title: requesterListing.title,
          active: requesterListing.active,
        }
      : null;
  const headlineListing = requesterHeadline ?? introduction.listing;
  const secondaryListing = isInbox
    ? requesterHeadline
      ? introduction.listing
      : null
    : requesterListing?.title
      ? {
          kind: requesterListing.kind,
          id: requesterListing.id,
          title: requesterListing.title,
          active: requesterListing.active,
        }
      : null;
  const match = introduction.matchPath;
  const canRespond = canWrite && isInbox && introduction.status === "requested";
  const canCancel =
    canWrite &&
    introduction.status === "accepted" &&
    introduction.report === null;
  const hasHeaderAction =
    (isBlind && (Boolean(match) || Boolean(requesterListing && !match))) ||
    canCancel;
  const canReport =
    canWrite &&
    introduction.status === "accepted" &&
    introduction.contactRevealedAt !== null &&
    !introduction.report;
  const canFeedback =
    canWrite &&
    introduction.status === "accepted" &&
    introduction.contactRevealedAt !== null;
  const report = introduction.report;
  const statusLabel =
    introduction.status === "accepted"
      ? tIntroductions("inContact")
      : t(`status.introduction.${introduction.status}`);
  const confirmPending =
    confirmAction === "accept"
      ? acceptPending
      : confirmAction === "decline"
        ? declinePending
        : cancelPending;
  const confirmError =
    confirmAction === "accept"
      ? acceptError
      : confirmAction === "decline"
        ? declineError
        : cancelError;

  async function acceptIntroduction(): Promise<boolean> {
    setAcceptPending(true);
    setAcceptError(null);

    try {
      const result = await onAccept(introduction.id);

      if (!result.ok) {
        setAcceptError(result.message);
        return false;
      }

      return true;
    } catch (error) {
      setAcceptError(actionError(error, t).message);
      return false;
    } finally {
      setAcceptPending(false);
    }
  }

  async function declineIntroduction(): Promise<boolean> {
    setDeclinePending(true);
    setDeclineError(null);

    try {
      const result = await onDecline(introduction.id);

      if (!result.ok) {
        setDeclineError(result.message);
        return false;
      }

      return true;
    } catch (error) {
      setDeclineError(actionError(error, t).message);
      return false;
    } finally {
      setDeclinePending(false);
    }
  }

  async function cancelIntroduction(): Promise<boolean> {
    setCancelPending(true);
    setCancelError(null);

    try {
      const result = await onCancel(introduction.id);

      if (!result.ok) {
        setCancelError(result.message);
        return false;
      }

      return true;
    } catch (error) {
      setCancelError(actionError(error, t).message);
      return false;
    } finally {
      setCancelPending(false);
    }
  }

  function openConfirmation(action: "accept" | "decline" | "cancel") {
    setAcceptError(null);
    setDeclineError(null);
    setCancelError(null);
    setConfirmAction(action);
  }

  async function confirmCurrentAction() {
    if (confirmAction === "accept") {
      const ok = await acceptIntroduction();

      if (ok) {
        setConfirmAction(null);
      }

      return;
    }

    if (confirmAction === "decline") {
      const ok = await declineIntroduction();

      if (ok) {
        setConfirmAction(null);
      }

      return;
    }

    if (confirmAction === "cancel") {
      const ok = await cancelIntroduction();

      if (ok) {
        setConfirmAction(null);
      }
    }
  }

  return (
    <li className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6">
      <article aria-labelledby={titleId} className="flex flex-col gap-5">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Badge
                variant={INTRODUCTION_STATUS_VARIANTS[introduction.status]}
              >
                {statusLabel}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {tIntroductions(isInbox ? "inbox" : "outbox")}
                {headlineListing
                  ? ` · ${t(
                      headlineListing.kind === "offer"
                        ? "common.offer"
                        : "common.need",
                    )}`
                  : null}
                {!requesterListing
                  ? ` · ${tIntroductions("spontaneous")}`
                  : null}
              </span>
              {report ? (
                <span className="text-xs font-medium text-muted-foreground">
                  · {tIntroductions("reported")}
                </span>
              ) : null}
            </div>

            <h2
              id={titleId}
              className="mt-2.5 text-xl leading-snug font-semibold tracking-[-0.015em] text-balance"
            >
              {headlineListing?.title ?? tIntroductions("listingUnavailable")}
            </h2>

            {secondaryListing ? (
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {tIntroductions(
                  isInbox ? "forYourListing" : "sentFromListing",
                  {
                    kind: t(
                      secondaryListing.kind === "offer"
                        ? "common.offer"
                        : "common.need",
                    ),
                    title: secondaryListing.title,
                  },
                )}
              </p>
            ) : isInbox && !requesterListing ? (
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {tIntroductions("noRequesterListing")}
              </p>
            ) : null}

            {isBlind ? (
              <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-relaxed text-muted-foreground">
                <Building2 aria-hidden="true" className="size-3.5 shrink-0" />
                <span>{counterpartName}</span>
                {blindCountry ? <span>· {blindCountry}</span> : null}
                {blindCertifications.length > 0 ? (
                  <span>· {blindCertifications.join(" · ")}</span>
                ) : null}
              </p>
            ) : null}

            {!isBlind && match ? (
              <Link
                href={match}
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "mt-3 w-fit",
                })}
              >
                <Radar aria-hidden="true" className="size-4" />
                {tIntroductions("viewMatch")}
              </Link>
            ) : !isBlind && requesterListing ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {tIntroductions("matchUnavailable")}
              </p>
            ) : null}
          </div>

          {hasHeaderAction ? (
            <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:items-end">
              {isBlind && match ? (
                <Link
                  href={match}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-4 text-sm font-semibold text-primary transition-colors hover:border-primary/50 hover:bg-primary/10 sm:w-auto"
                >
                  <Radar aria-hidden="true" className="size-4" />
                  {tIntroductions("viewMatch")}
                </Link>
              ) : null}

              {isBlind && requesterListing && !match ? (
                <p className="max-w-[14rem] text-xs leading-relaxed text-muted-foreground">
                  {tIntroductions("matchUnavailable")}
                </p>
              ) : null}

              {canCancel ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="w-full text-muted-foreground hover:text-danger sm:w-auto"
                  onClick={() => openConfirmation("cancel")}
                >
                  {tIntroductions("cancelDeal")}
                </Button>
              ) : null}
            </div>
          ) : null}
        </header>

        <div
          className={
            isBlind
              ? "min-w-0"
              : "grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8"
          }
        >
          <div className="min-w-0">
            {introduction.message ? (
              <blockquote className="border-l-2 border-accent pl-3 text-sm leading-relaxed text-muted-foreground">
                {introduction.message}
              </blockquote>
            ) : null}

            {introduction.messageHidden ? (
              <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                {tIntroductions("messageHiddenBody")}
              </p>
            ) : null}

            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
              <span>
                {tIntroductions("requestedAgo", {
                  time: formatRelativeDays(introduction.createdAt, locale),
                })}
              </span>

              {introduction.status === "requested" ? (
                <span>
                  {tIntroductions("expiresIn", {
                    time: formatRelativeDays(introduction.expiresAt, locale),
                  })}
                </span>
              ) : null}

              {introduction.status === "expired" ? (
                <span>
                  {tIntroductions("expiredAgo", {
                    time: formatRelativeDays(introduction.expiresAt, locale),
                  })}
                </span>
              ) : null}

              {(introduction.status === "accepted" ||
                introduction.status === "cancelled") &&
              introduction.contactRevealedAt ? (
                <span>
                  {tIntroductions("inContactAgo", {
                    time: formatRelativeDays(
                      introduction.contactRevealedAt,
                      locale,
                    ),
                  })}
                </span>
              ) : null}
            </div>

            <details className="mt-4 border-t border-border pt-3">
              <summary className="cursor-pointer text-xs font-semibold text-foreground">
                {tIntroductions("termsTitle")}
              </summary>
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
            </details>
          </div>

          {!isBlind ? (
            <aside className="flex flex-col gap-4 border-t border-border pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="grid size-9 shrink-0 place-items-center rounded-sm bg-primary text-[0.6875rem] font-semibold text-primary-foreground"
                >
                  {initials(counterpart.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {counterpartName}
                  </p>
                  {counterpart.city || counterpart.region ? (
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

              {introduction.status === "accepted" ? (
                <IntroContact introduction={introduction} />
              ) : null}

              {introduction.status === "accepted" ? (
                <section className="flex flex-col gap-3 border-t border-border pt-3">
                  <h3 className="label-tech">
                    {tIntroductions("nextStepTitle")}
                  </h3>

                  {!introduction.contactRevealedAt ? (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {tIntroductions("awaitingCounterpartContract")}
                    </p>
                  ) : null}

                  {report ? (
                    <DealReportPanel
                      report={report}
                      viewerOrganizationId={viewerOrganizationId}
                      counterpartName={counterpartName}
                      canWrite={canWrite}
                      onUpdated={(updated) =>
                        onReportUpdated(introduction.id, updated)
                      }
                    />
                  ) : canReport ? (
                    <ReportDealForm
                      introductionId={introduction.id}
                      counterpartName={counterpartName}
                      onReported={(created) =>
                        onReportUpdated(introduction.id, created)
                      }
                    />
                  ) : null}

                  {canFeedback ? (
                    introduction.viewerFeedbackSubmitted ? (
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
                    )
                  ) : null}

                  {!canWrite ? (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {tIntroductions("readOnly")}
                    </p>
                  ) : null}
                </section>
              ) : null}
            </aside>
          ) : null}
        </div>

        {isBlind &&
        (canRespond ||
          (introduction.status === "requested" && !isInbox) ||
          !canWrite) ? (
          <footer className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-[42ch] text-xs leading-relaxed text-muted-foreground">
              {canWrite
                ? tIntroductions("footerHint")
                : tIntroductions("readOnly")}
            </p>

            {canRespond ? (
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full sm:w-auto"
                  onClick={() => openConfirmation("decline")}
                >
                  {tIntroductions("decline")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="w-full sm:w-auto"
                  onClick={() => openConfirmation("accept")}
                >
                  {tIntroductions("accept")}
                </Button>
              </div>
            ) : introduction.status === "requested" && !isInbox ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock aria-hidden="true" className="size-3.5" />
                {tIntroductions("awaitingResponse")}
              </p>
            ) : null}
          </footer>
        ) : null}
      </article>

      <DealDialog
        open={confirmAction !== null}
        onClose={() => {
          if (!confirmPending) {
            setConfirmAction(null);
          }
        }}
        title={
          confirmAction === "cancel"
            ? tIntroductions("cancelDialogTitle")
            : confirmAction === "decline"
              ? tIntroductions("declineDialogTitle", {
                  organization: counterpartName,
                })
              : tIntroductions("acceptDialogTitle", {
                  organization: counterpartName,
                })
        }
        description={
          confirmAction === "cancel"
            ? tIntroductions("cancelDialogDescription")
            : confirmAction === "decline"
              ? tIntroductions("declineDialogDescription")
              : tIntroductions("acceptDialogDescription")
        }
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmAction(null)}
              disabled={confirmPending}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant={confirmAction === "accept" ? "default" : "destructive"}
              onClick={() => void confirmCurrentAction()}
              disabled={confirmPending}
            >
              {confirmPending
                ? t("common.processing")
                : confirmAction === "cancel"
                  ? tIntroductions("cancelDeal")
                  : confirmAction === "decline"
                    ? tIntroductions("decline")
                    : tIntroductions("accept")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {confirmAction === "cancel"
              ? tIntroductions("cancelDialogNote")
              : confirmAction === "decline"
                ? tIntroductions("declineDialogNote")
                : tIntroductions("acceptDialogNote")}
          </p>
          {confirmError ? (
            <p role="alert" className="text-sm text-danger">
              {confirmError}
            </p>
          ) : null}
        </div>
      </DealDialog>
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
