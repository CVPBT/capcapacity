"use client";

import { cn } from "cn";
import {
  ArrowRight,
  FileText,
  Info,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { CommissionSummary } from "@/features/deals/components/commission-summary";
import { DealStatusBadge } from "@/features/deals/components/deal-status-badge";
import { DealTermsAcceptance } from "@/features/deals/components/deal-terms-acceptance";
import { DealTimeline } from "@/features/deals/components/deal-timeline";
import { MilestoneList } from "@/features/deals/components/milestone-list";
import { ReviewSection } from "@/features/deals/components/review-section";
import { type ActionResult, actionError } from "@/features/deals/errors";
import { formatDate, formatMoney, initials } from "@/features/deals/format";
import { toDealDetail } from "@/features/deals/presenters";
import {
  counterpartOrganization,
  type DealDetail,
  type DealTerms,
  type OrganizationSummary,
  type PaymentStatus,
  type Review,
  viewerOrganization,
} from "@/features/deals/types";
import { trpc } from "@/lib/trpc/react";

type BadgeVariant =
  | "neutral"
  | "outline"
  | "success"
  | "warning"
  | "danger"
  | "accent";

const PAYMENT_STATUS_VARIANTS: Record<PaymentStatus, BadgeVariant> = {
  awaiting_funding: "warning",
  partially_funded: "warning",
  fully_funded: "accent",
  released: "success",
};

type Props = {
  initialDeal: DealDetail;
  terms: DealTerms;
};

function DealRoom({ initialDeal, terms }: Props) {
  const t = useTranslations("Deals.deal");
  const tDeals = useTranslations("Deals");
  const [current, setCurrent] = useState(initialDeal);
  const [notice, setNotice] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);
  const utils = trpc.useUtils();
  const acceptTerms = trpc.deal.acceptTerms.useMutation();
  const updateMilestone = trpc.deal.updateMilestone.useMutation();
  const createReview = trpc.review.create.useMutation();

  const viewer = viewerOrganization(current);
  const counterpart = counterpartOrganization(current);
  const isDraft = current.status === "draft";

  async function invalidateDealViews() {
    await Promise.all([
      utils.deal.get.invalidate(),
      utils.deal.list.invalidate(),
      utils.intro.list.invalidate(),
      utils.match.list.invalidate(),
    ]);
  }

  async function refreshDeal() {
    const dto = await utils.deal.get.fetch({ id: current.id });
    const next = toDealDetail(dto, terms.policy);

    if (next) {
      setCurrent(next);
    }
  }

  async function acceptDealTerms(): Promise<ActionResult> {
    setNotice(null);

    try {
      const dto = await acceptTerms.mutateAsync({
        dealId: current.id,
        acceptTerms: true,
        termsVersion: terms.version,
      });
      const next = toDealDetail(dto, terms.policy);

      if (next) {
        setCurrent(next);
      }

      await invalidateDealViews();
      setNotice({ kind: "success", message: t("dealTerms.acceptedNotice") });

      return { ok: true };
    } catch (error) {
      return actionError(error, tDeals);
    }
  }

  async function changeMilestone(
    milestoneId: string,
    action: "submit" | "accept",
  ): Promise<ActionResult> {
    setNotice(null);

    try {
      await updateMilestone.mutateAsync({
        dealId: current.id,
        milestoneId,
        action,
      });
      await refreshDeal();
      await invalidateDealViews();
      setNotice({
        kind: "success",
        message:
          action === "submit"
            ? t("milestones.submittedNotice")
            : t("milestones.acceptedNotice"),
      });

      return { ok: true };
    } catch (error) {
      return actionError(error, tDeals);
    }
  }

  async function publishReview(
    rating: Review["rating"],
    comment: string,
  ): Promise<ActionResult> {
    setNotice(null);

    try {
      await createReview.mutateAsync({
        dealId: current.id,
        rating,
        comment,
      });
      await refreshDeal();
      await invalidateDealViews();
      setNotice({ kind: "success", message: t("reviews.publishedNotice") });

      return { ok: true };
    } catch (error) {
      return actionError(error, tDeals);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5 sm:px-6">
          <h2 className="label-tech">{t("partiesLabel")}</h2>
          <DealStatusBadge status={current.status} />
        </div>

        <div className="grid gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:p-6">
          <Party
            organization={current.buyerOrganization}
            partyRole="buyer"
            isViewer={current.viewerRole === "buyer"}
          />
          <ArrowRight
            aria-hidden="true"
            className="hidden size-4 text-muted-foreground sm:block"
          />
          <Party
            organization={current.supplierOrganization}
            partyRole="supplier"
            isViewer={current.viewerRole === "supplier"}
            align="end"
          />
        </div>

        <CommissionSummary deal={current} />
      </div>

      {notice ? (
        <output
          className={cn(
            "block rounded-md border px-3 py-2 text-sm",
            notice.kind === "success"
              ? "border-success/25 bg-success-subtle text-success"
              : "border-danger/25 bg-danger-subtle text-danger",
          )}
        >
          {notice.message}
        </output>
      ) : null}

      {isDraft ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <div className="flex min-w-0 flex-col gap-6">
            <DealTermsAcceptance
              deal={current}
              terms={terms}
              onAccept={acceptDealTerms}
            />
            <BusinessTerms deal={current} />
          </div>

          <div className="flex flex-col gap-6">
            <ContactCard deal={current} />
            <DealTimeline events={current.events} />
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <div className="flex min-w-0 flex-col gap-6">
            <BusinessTerms deal={current} />
            <MilestoneList
              milestones={current.milestones}
              currency={current.currency}
              viewerRole={current.viewerRole}
              dealStatus={current.status}
              onAction={changeMilestone}
            />
            <DocumentsSection deal={current} />
            <ReviewSection
              reviews={current.reviews}
              dealStatus={current.status}
              viewerOrganization={viewer}
              counterpartOrganization={counterpart}
              onSubmit={publishReview}
            />
          </div>

          <div className="flex flex-col gap-6">
            <PaymentCard deal={current} />
            <ContactCard deal={current} />
            <DealTimeline events={current.events} />
          </div>
        </div>
      )}
    </div>
  );
}

function Party({
  organization,
  partyRole,
  isViewer,
  align = "start",
}: {
  organization: OrganizationSummary;
  partyRole: "buyer" | "supplier";
  isViewer: boolean;
  align?: "start" | "end";
}) {
  const t = useTranslations("Deals.common");

  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-3",
        align === "end" && "sm:flex-row-reverse sm:text-right",
      )}
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-md bg-primary text-xs font-semibold text-primary-foreground"
      >
        {initials(organization.name)}
      </span>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {t(partyRole)}
          {isViewer ? (
            <Badge variant="outline" className="text-[0.625rem]">
              {t("you")}
            </Badge>
          ) : null}
        </p>
        <p className="truncate text-base font-semibold text-foreground">
          {organization.name}
        </p>
        {organization.location ? (
          <p className="text-xs text-muted-foreground">
            {organization.location}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function BusinessTerms({ deal }: { deal: DealDetail }) {
  const t = useTranslations("Deals.deal");
  const locale = useLocale();
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6"
    >
      <div className="flex max-w-[65ch] flex-col gap-1 border-b border-border pb-4">
        <h2 id={titleId} className="text-h3">
          {t("termsTitle")}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t("termsDescription")}
        </p>
      </div>

      <dl className="grid gap-4 pt-4 sm:grid-cols-2">
        {deal.scope ? (
          <div className="sm:col-span-2">
            <dt className="label-tech">{t("scope")}</dt>
            <dd className="mt-1 max-w-[70ch] text-sm leading-relaxed text-foreground">
              {deal.scope}
            </dd>
          </div>
        ) : null}

        <div>
          <dt className="label-tech">{t("amount")}</dt>
          <dd className="mt-1 text-sm font-semibold text-foreground tabular-nums">
            {formatMoney(deal.amount, deal.currency, locale)}
          </dd>
        </div>
        <div>
          <dt className="label-tech">{t("currency")}</dt>
          <dd className="mt-1 text-sm font-medium text-foreground">
            {deal.currency}
          </dd>
        </div>
        <div>
          <dt className="label-tech">{t("dealReference")}</dt>
          <dd className="mt-1 font-mono text-xs break-all text-muted-foreground">
            {deal.id}
          </dd>
        </div>
        <div>
          <dt className="label-tech">{t("introductionReference")}</dt>
          <dd className="mt-1 font-mono text-xs break-all text-muted-foreground">
            {deal.introductionId}
          </dd>
        </div>
        <div>
          <dt className="label-tech">{t("created")}</dt>
          <dd className="mt-1 text-sm text-foreground">
            <time dateTime={deal.createdAt}>
              {formatDate(deal.createdAt, locale)}
            </time>
          </dd>
        </div>
        <div>
          <dt className="label-tech">{t("updated")}</dt>
          <dd className="mt-1 text-sm text-foreground">
            <time dateTime={deal.updatedAt}>
              {formatDate(deal.updatedAt, locale)}
            </time>
          </dd>
        </div>
      </dl>
    </section>
  );
}

function DocumentsSection({ deal }: { deal: DealDetail }) {
  const t = useTranslations("Deals.deal");
  const tKinds = useTranslations("Deals.deal.documents.kinds");
  const locale = useLocale();
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6"
    >
      <div className="flex max-w-[65ch] flex-col gap-1 border-b border-border pb-4">
        <h2 id={titleId} className="text-h3">
          {t("documents.title")}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t("documents.description")}
        </p>
      </div>

      {deal.documents.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-border-strong bg-surface-subtle p-4 text-sm text-muted-foreground">
          {t("documents.empty")}
        </p>
      ) : (
        <ul className="flex flex-col">
          {deal.documents.map((document) => (
            <li
              key={document.id}
              className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3 first:border-t-0 first:pt-4 last:pb-0"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-md border border-border bg-surface-subtle text-muted-foreground">
                  <FileText
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.75}
                  />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {document.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("documents.addedOn", {
                      date: formatDate(document.addedAt, locale),
                    })}
                  </p>
                </div>
              </div>
              <Badge variant="outline">{tKinds(document.kind)}</Badge>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-4 flex items-start gap-2 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
        <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        {t("documents.phaseNote")}
      </p>
    </section>
  );
}

function ContactCard({ deal }: { deal: DealDetail }) {
  const t = useTranslations("Deals.deal.contact");
  const contact = deal.contact;

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-5 shadow-xs">
      <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
        <h2 className="text-h3">{t("title")}</h2>
        <Badge variant={contact ? "success" : "outline"}>
          {contact ? t("revealed") : t("locked")}
        </Badge>
      </div>

      {contact ? (
        <address className="flex min-w-0 flex-col gap-2 text-sm not-italic">
          {contact.name ? (
            <p className="font-medium text-foreground">{contact.name}</p>
          ) : null}
          {contact.email ? (
            <a
              href={`mailto:${contact.email}`}
              className="flex min-w-0 items-center gap-2 text-primary underline-offset-4 hover:underline"
            >
              <Mail
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
              <span className="min-w-0 break-all">{contact.email}</span>
            </a>
          ) : null}
          {contact.phone ? (
            <a
              href={`tel:${contact.phone.replace(/\s+/g, "")}`}
              className="flex min-w-0 items-center gap-2 hover:text-primary"
            >
              <Phone
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
              <span className="truncate">{contact.phone}</span>
            </a>
          ) : null}
        </address>
      ) : (
        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          {t("lockedBody")}
        </p>
      )}
    </section>
  );
}

function PaymentCard({ deal }: { deal: DealDetail }) {
  const t = useTranslations("Deals.deal.payment");
  const tDispute = useTranslations("Deals.deal.dispute");
  const tStatus = useTranslations("Deals.status.payment");
  const locale = useLocale();
  const titleId = useId();
  const payment = deal.payment;
  const fundedPercent =
    deal.amount <= 0
      ? 0
      : Math.min(Math.round((payment.fundedAmount / deal.amount) * 100), 100);
  const outstanding = Math.max(deal.amount - payment.fundedAmount, 0);

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <h2 id={titleId} className="text-h3">
          {t("title")}
        </h2>
        <Badge variant={PAYMENT_STATUS_VARIANTS[payment.status]}>
          {tStatus(payment.status)}
        </Badge>
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm text-muted-foreground">{t("funded")}</span>
          <span className="text-lg font-semibold text-foreground tabular-nums">
            {formatMoney(payment.fundedAmount, deal.currency, locale)}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={t("progressLabel")}
          aria-valuemin={0}
          aria-valuemax={deal.amount}
          aria-valuenow={payment.fundedAmount}
          aria-valuetext={t("fundedOf", {
            funded: formatMoney(payment.fundedAmount, deal.currency, locale),
            total: formatMoney(deal.amount, deal.currency, locale),
          })}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-subtle"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${fundedPercent}%` }}
          />
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
          {t("fundedOf", {
            funded: formatMoney(payment.fundedAmount, deal.currency, locale),
            total: formatMoney(deal.amount, deal.currency, locale),
          })}
        </p>
      </div>

      <dl className="flex flex-col gap-2 text-sm">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">{t("released")}</dt>
          <dd className="font-medium text-foreground tabular-nums">
            {formatMoney(payment.releasedAmount, deal.currency, locale)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">{t("outstanding")}</dt>
          <dd className="font-medium text-foreground tabular-nums">
            {formatMoney(outstanding, deal.currency, locale)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">{t("method")}</dt>
          <dd className="font-medium text-foreground">{t("methodValue")}</dd>
        </div>
      </dl>

      <p className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
        {t("manualNote")}
      </p>

      {payment.lastUpdatedAt ? (
        <p className="text-[0.6875rem] text-muted-foreground">
          {t("updatedOn", {
            date: formatDate(payment.lastUpdatedAt, locale),
          })}
        </p>
      ) : null}

      {deal.status === "disputed" ? (
        <Alert variant="danger" title={tDispute("activeTitle")}>
          {tDispute("activeBody")}
        </Alert>
      ) : null}

      <p className="flex items-start gap-2 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        {tDispute("phaseNote")}
      </p>
    </section>
  );
}

export { DealRoom };
