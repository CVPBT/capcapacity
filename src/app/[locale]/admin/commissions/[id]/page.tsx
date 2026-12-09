import { ArrowLeft, HandCoins } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { AdminReportActions } from "@/features/commissions/components/admin-report-actions";
import {
  DealInvoiceStatusBadge,
  DealReportStatusBadge,
} from "@/features/commissions/components/report-status-badge";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatPercent,
  initials,
} from "@/features/deals/format";
import { Link } from "@/i18n/navigation";
import { requirePlatformAdmin } from "@/server/auth/platform-admin";
import { getPrisma } from "@/server/db/client";
import { getDealForAdmin } from "@/server/modules/commissions/service";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

export const instant = false;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({
    locale,
    namespace: "Admin.commissions",
  });

  return {
    title: t("detail.metaTitle"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminCommissionDetailPage({ params }: Props) {
  const { locale, id } = await params;
  const session = await requirePlatformAdmin(locale);
  const t = await getTranslations("Admin.commissions");
  const report = await getDealForAdmin({
    db: getPrisma(),
    adminEmail: session.user.email,
    reportId: id,
  });

  if (!report) {
    notFound();
  }

  const listing = report.introduction.offer ?? report.introduction.need;
  const listingKind = report.introduction.offer ? "offer" : "need";
  const counterpart =
    report.reporterOrganization.id === report.introduction.fromOrganization.id
      ? report.introduction.toOrganization
      : report.introduction.fromOrganization;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <Link
          href="/admin/commissions"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t("detail.back")}
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="label-tech">{t("detail.eyebrow")}</span>
              <DealReportStatusBadge status={report.status} />
              <DealInvoiceStatusBadge status={report.invoiceStatus} />
            </div>
            <h2 className="max-w-[28ch] text-h2 text-balance">
              {report.reporterOrganization.name}
              <span className="px-2 text-muted-foreground">→</span>
              {report.counterpartOrganization.name}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t("detail.reference", { id: report.id })}
            </p>
          </div>

          <div className="rounded-lg border border-border bg-surface px-4 py-3 text-right">
            <p className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
              {t("detail.commission")}
            </p>
            <p className="font-heading text-2xl leading-tight font-semibold tabular-nums">
              {formatMoney(
                Number(report.commissionAmount),
                report.currency,
                locale,
              )}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {formatPercent(Number(report.commissionRate), locale)}
              {" · "}
              {formatMoney(Number(report.amount), report.currency, locale)}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-5">
          <h3 className="font-heading text-base font-semibold">
            {t("detail.partiesTitle")}
          </h3>

          <div className="grid gap-3 sm:grid-cols-2">
            <Party
              label={t("detail.reporter")}
              organization={report.reporterOrganization}
              user={report.reporterUser}
            />
            <Party
              label={t("detail.counterpart")}
              organization={report.counterpartOrganization}
              user={null}
            />
          </div>

          <dl className="grid gap-3 border-t border-border pt-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">
                {t("detail.closedAt")}
              </dt>
              <dd className="mt-0.5 font-medium">
                {formatDate(report.closedAt.toISOString(), locale)}
              </dd>
            </div>
            {report.confirmedAt ? (
              <div>
                <dt className="text-xs text-muted-foreground">
                  {t("detail.confirmedAt")}
                </dt>
                <dd className="mt-0.5 font-medium">
                  {formatDateTime(report.confirmedAt.toISOString(), locale)}
                  {report.confirmedByUser
                    ? ` · ${report.confirmedByUser.name}`
                    : ""}
                </dd>
              </div>
            ) : null}
          </dl>

          <div className="border-t border-border pt-4">
            <h4 className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
              {t("detail.notesTitle")}
            </h4>
            <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-foreground">
              {report.notes || t("detail.noNotes")}
            </p>
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-5">
          <h3 className="font-heading text-base font-semibold">
            {t("detail.introductionTitle")}
          </h3>

          <div className="flex flex-col gap-1">
            <p className="text-xs text-muted-foreground">
              {t("detail.listing")}
            </p>
            <p className="text-sm font-medium">
              {listing
                ? t(`listingKinds.${listingKind}`, { title: listing.title })
                : t("listingUnavailable")}
            </p>
          </div>

          <dl className="grid gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">
                {t("detail.introductionStatus")}
              </dt>
              <dd className="mt-0.5">
                <Badge variant="outline">
                  {t(`introductionStatuses.${report.introduction.status}`)}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {t("detail.introductionCreatedAt")}
              </dt>
              <dd className="mt-0.5 font-medium">
                {formatDate(
                  report.introduction.createdAt.toISOString(),
                  locale,
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {t("detail.fromOrganization")}
              </dt>
              <dd className="mt-0.5 font-medium">
                {report.introduction.fromOrganization.name}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {t("detail.toOrganization")}
              </dt>
              <dd className="mt-0.5 font-medium">
                {report.introduction.toOrganization.name}
              </dd>
            </div>
          </dl>

          {report.introduction.message ? (
            <blockquote className="border-l-2 border-accent pl-3 text-sm leading-relaxed text-muted-foreground">
              {report.introduction.message}
            </blockquote>
          ) : null}

          <div className="flex items-center gap-2 rounded-md bg-surface-subtle p-3 text-xs text-muted-foreground">
            <HandCoins aria-hidden="true" className="size-4 shrink-0" />
            {t("detail.counterpartHint", { organization: counterpart.name })}
          </div>
        </section>
      </div>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <AdminReportActions
          locale={locale}
          reportId={report.id}
          status={report.status}
          invoiceStatus={report.invoiceStatus}
          invoiceNumber={report.invoiceNumber}
        />

        <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:p-5">
          <h3 className="font-heading text-base font-semibold">
            {t("detail.invoiceTitle")}
          </h3>
          <dl className="grid gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">
                {t("detail.invoiceStatus")}
              </dt>
              <dd className="mt-0.5">
                <DealInvoiceStatusBadge status={report.invoiceStatus} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {t("detail.invoiceNumber")}
              </dt>
              <dd className="mt-0.5 font-medium tabular-nums">
                {report.invoiceNumber || t("detail.notSet")}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {t("detail.invoicedAt")}
              </dt>
              <dd className="mt-0.5 font-medium">
                {report.invoicedAt
                  ? formatDate(report.invoicedAt.toISOString(), locale)
                  : t("detail.notSet")}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {t("detail.paidAt")}
              </dt>
              <dd className="mt-0.5 font-medium">
                {report.paidAt
                  ? formatDate(report.paidAt.toISOString(), locale)
                  : t("detail.notSet")}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {t("detail.createdAt")}
              </dt>
              <dd className="mt-0.5 font-medium">
                {formatDateTime(report.createdAt.toISOString(), locale)}
              </dd>
            </div>
          </dl>
        </section>
      </section>
    </div>
  );
}

function Party({
  label,
  organization,
  user,
}: {
  label: string;
  organization: { name: string; slug: string };
  user: { name: string } | null;
}) {
  return (
    <div className="flex items-start gap-3 rounded-md border border-border bg-surface-subtle p-3">
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-sm bg-primary text-[0.6875rem] font-semibold text-primary-foreground"
      >
        {initials(organization.name)}
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-0.5 truncate text-sm font-medium">
          {organization.name}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {user ? user.name : organization.slug}
        </p>
      </div>
    </div>
  );
}
