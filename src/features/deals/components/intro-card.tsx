"use client";

import { cn } from "cn";
import {
  ArrowLeftRight,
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
import { type ActionResult, actionError } from "@/features/deals/errors";
import { formatDate, formatRelativeDays } from "@/features/deals/format";
import { toContactDetails } from "@/features/deals/presenters";
import type {
  ContactDetails,
  Introduction,
  IntroductionReport,
  IntroductionStatus,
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
  const isInbox = introduction.direction === "inbox";
  const requesterListing = introduction.requesterListing;
  const viewerListing = isInbox ? introduction.listing : requesterListing;
  const counterpartListing = isInbox ? requesterListing : introduction.listing;
  const match = introduction.matchPath;
  const canRespond = canWrite && isInbox && introduction.status === "requested";
  const canCancel =
    canWrite &&
    introduction.status === "accepted" &&
    introduction.report === null;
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
    <li className="overflow-hidden rounded-xl border border-border border-t-2 border-t-primary bg-surface shadow-xs">
      <article aria-labelledby={titleId} className="flex flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-subtle/35 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={INTRODUCTION_STATUS_VARIANTS[introduction.status]}>
              {statusLabel}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {tIntroductions(isInbox ? "inbox" : "outbox")}
              {!requesterListing ? ` · ${tIntroductions("spontaneous")}` : null}
            </span>
            {report ? (
              <Badge variant="outline">{tIntroductions("reported")}</Badge>
            ) : null}
          </div>
          <span className="text-xs text-muted-foreground">
            {tIntroductions("requestedAgo", {
              time: formatRelativeDays(introduction.createdAt, locale),
            })}
          </span>
        </header>

        <div
          className={cn(
            "grid gap-5 p-5 sm:p-6",
            !isBlind && "lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-8",
          )}
        >
          <div className="flex min-w-0 flex-col gap-4">
            <h2 id={titleId} className="sr-only">
              {viewerListing?.title ??
                counterpartListing?.title ??
                tIntroductions("listingUnavailable")}
            </h2>

            <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-stretch">
              <PairListing
                label={tIntroductions("yourListing")}
                kind={viewerListing?.kind ?? null}
                title={viewerListing?.title ?? null}
                fallback={tIntroductions("noRequesterListing")}
              />
              <div className="flex items-center justify-center">
                <span className="grid size-8 place-items-center rounded-full border border-border bg-surface text-primary">
                  <ArrowLeftRight
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.75}
                  />
                </span>
              </div>
              <PairListing
                label={tIntroductions("counterpartListing")}
                kind={counterpartListing?.kind ?? null}
                title={counterpartListing?.title ?? null}
                fallback={tIntroductions("noRequesterListing")}
                hidden={Boolean(
                  counterpartListing && !counterpartListing.title,
                )}
              />
            </div>

            {isBlind ? (
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <Building2 aria-hidden="true" className="size-3.5 shrink-0" />
                <span>{counterpartName}</span>
                {blindCountry ? <span>· {blindCountry}</span> : null}
                {blindCertifications.length > 0 ? (
                  <span>· {blindCertifications.join(" · ")}</span>
                ) : null}
              </p>
            ) : null}

            {introduction.message && isInbox ? (
              <blockquote className="rounded-lg border border-border bg-surface-subtle/40 px-4 py-3 text-sm leading-relaxed text-muted-foreground">
                {introduction.message}
              </blockquote>
            ) : null}

            {introduction.messageHidden ? (
              <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                {tIntroductions("messageHiddenBody")}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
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

            {introduction.status === "declined" ? (
              <p className="rounded-md border border-danger/20 bg-danger-subtle px-3 py-2 text-xs leading-relaxed text-danger">
                {t("matchStatus.declinedBody")}
              </p>
            ) : introduction.status === "expired" ? (
              <p className="rounded-md border border-border bg-surface-subtle px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                {t("matchStatus.expiredBody")}
              </p>
            ) : introduction.status === "cancelled" ? (
              <p className="rounded-md border border-border bg-surface-subtle px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                {t("matchStatus.cancelledBody")}
              </p>
            ) : null}

            {match ? (
              <Link
                href={match}
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "w-fit",
                })}
              >
                <Radar aria-hidden="true" className="size-4" />
                {tIntroductions("viewMatch")}
              </Link>
            ) : requesterListing && !isBlind ? (
              <p className="text-xs leading-relaxed text-muted-foreground">
                {tIntroductions("matchUnavailable")}
              </p>
            ) : null}
          </div>

          {!isBlind ? (
            <aside className="flex flex-col gap-4 border-t border-border pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="min-w-0 truncate text-sm font-medium">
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

                  {canCancel ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="w-full justify-start text-muted-foreground hover:text-danger"
                      onClick={() => openConfirmation("cancel")}
                    >
                      {tIntroductions("cancelDeal")}
                    </Button>
                  ) : null}
                </section>
              ) : null}
            </aside>
          ) : null}
        </div>

        {canRespond ||
        (introduction.status === "requested" && !isInbox) ||
        (!canWrite && isBlind) ? (
          <footer className="flex flex-col gap-3 border-t border-border bg-surface-subtle/25 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            {canRespond ? (
              <>
                <p className="max-w-[42ch] text-xs leading-relaxed text-muted-foreground">
                  {tIntroductions("footerHint")}
                </p>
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
              </>
            ) : introduction.status === "requested" && !isInbox ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock aria-hidden="true" className="size-3.5" />
                {tIntroductions("awaitingResponse")}
              </p>
            ) : (
              <p className="text-xs leading-relaxed text-muted-foreground">
                {tIntroductions("readOnly")}
              </p>
            )}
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

function PairListing({
  label,
  kind,
  title,
  fallback,
  hidden = false,
}: {
  label: string;
  kind: "offer" | "need" | null;
  title: string | null;
  fallback: string;
  hidden?: boolean;
}) {
  const t = useTranslations("Deals");
  const tIntroductions = useTranslations("Deals.introductions");

  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-surface-subtle/40 p-3.5">
      <span className="label-tech">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {kind ? (
          <Badge variant={kind === "offer" ? "accent" : "outline"}>
            {t(kind === "offer" ? "common.offer" : "common.need")}
          </Badge>
        ) : null}
      </div>
      {hidden ? (
        <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
          <Lock aria-hidden="true" className="size-3.5 shrink-0" />
          {tIntroductions("proposalHidden")}
        </p>
      ) : (
        <p
          className={cn(
            "text-sm leading-snug font-semibold break-words",
            !title && "font-normal text-muted-foreground",
          )}
        >
          {title ?? fallback}
        </p>
      )}
    </div>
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
    <div className="overflow-hidden rounded-lg border border-success/25 bg-success-subtle/60">
      <p className="flex items-center gap-1.5 border-b border-success/20 px-3.5 py-2.5 text-xs font-semibold text-success">
        <CircleCheck aria-hidden="true" className="size-3.5" />
        {t("contactRevealedTitle")}
      </p>
      <address className="flex flex-col gap-2 p-3.5 text-sm not-italic">
        {contact.name ? (
          <p className="font-semibold text-foreground">{contact.name}</p>
        ) : null}
        {contact.email ? (
          <a
            href={`mailto:${contact.email}`}
            className="flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-2 text-xs text-foreground transition-colors hover:border-primary/35 hover:text-primary"
          >
            <Mail aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="min-w-0 truncate">{contact.email}</span>
          </a>
        ) : null}
        {contact.phone ? (
          <a
            href={`tel:${contact.phone.replace(/\s+/g, "")}`}
            className="flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-2 text-xs text-foreground transition-colors hover:border-primary/35 hover:text-primary"
          >
            <Phone aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="min-w-0 truncate">{contact.phone}</span>
          </a>
        ) : null}
        {revealedAt ? (
          <p className="text-[0.6875rem] leading-relaxed text-muted-foreground">
            {t("contactRevealedOn", {
              date: formatDate(revealedAt, locale),
            })}
          </p>
        ) : null}
      </address>
    </div>
  );
}

export { IntroCard };
