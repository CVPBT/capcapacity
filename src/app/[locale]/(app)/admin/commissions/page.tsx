import { HandCoins, SearchX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  DealInvoiceStatusBadge,
  DealReportStatusBadge,
} from "@/features/commissions/components/report-status-badge";
import {
  DEAL_REPORT_INVOICE_STATUSES,
  DEAL_REPORT_STATUSES,
  isDealReportInvoiceStatus,
  isDealReportStatus,
} from "@/features/commissions/status";
import {
  formatDate,
  formatMoney,
  formatPercent,
} from "@/features/deals/format";
import { Link } from "@/i18n/navigation";
import { requirePlatformAdmin } from "@/server/auth/platform-admin";
import { getPrisma } from "@/server/db/client";
import { listDealsForAdmin } from "@/server/modules/commissions/service";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    status?: string | string[];
    invoice?: string | string[];
  }>;
};

export const instant = false;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({
    locale,
    namespace: "Admin.commissions",
  });

  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminCommissionsPage({
  params,
  searchParams,
}: Props) {
  const { locale } = await params;
  const session = await requirePlatformAdmin(locale);
  const t = await getTranslations("Admin.commissions");
  const query = await searchParams;
  const statusValue = firstValue(query.status);
  const invoiceValue = firstValue(query.invoice);
  const status = isDealReportStatus(statusValue) ? statusValue : undefined;
  const invoiceStatus = isDealReportInvoiceStatus(invoiceValue)
    ? invoiceValue
    : undefined;

  const reports = await listDealsForAdmin({
    db: getPrisma(),
    adminEmail: session.user.email,
    status,
    invoiceStatus,
  });

  const hasFilters = Boolean(status || invoiceStatus);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-[65ch] flex-col gap-1">
        <h2 className="text-h2">{t("title")}</h2>
      </div>

      <form
        method="get"
        className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-end sm:p-5"
      >
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="commissionStatus">{t("statusFilter")}</Label>
          <Select
            id="commissionStatus"
            name="status"
            defaultValue={status ?? ""}
          >
            <option value="">{t("allStatuses")}</option>
            {DEAL_REPORT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`statuses.${value}`)}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="commissionInvoice">{t("invoiceFilter")}</Label>
          <Select
            id="commissionInvoice"
            name="invoice"
            defaultValue={invoiceStatus ?? ""}
          >
            <option value="">{t("allInvoiceStatuses")}</option>
            {DEAL_REPORT_INVOICE_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`invoiceStatuses.${value}`)}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm">
            {t("applyFilters")}
          </Button>
          {hasFilters ? (
            <Link
              href="/admin/commissions"
              className="inline-flex h-8 items-center rounded-sm px-3 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {t("clearFilters")}
            </Link>
          ) : null}
        </div>
      </form>

      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-foreground">
          {t("count", { count: reports.length })}
        </h3>
      </div>

      {reports.length === 0 ? (
        <EmptyState
          icon={hasFilters ? SearchX : HandCoins}
          title={hasFilters ? t("emptyFilteredTitle") : t("emptyTitle")}
          description={hasFilters ? t("emptyFilteredBody") : t("emptyBody")}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {reports.map((report) => {
            const listing =
              report.introduction.offer ?? report.introduction.need;
            const listingKind = report.introduction.offer ? "offer" : "need";

            return (
              <li key={report.id}>
                <Link
                  href={`/admin/commissions/${report.id}`}
                  className="group block rounded-lg border border-border bg-surface p-4 transition-colors hover:border-border-strong sm:p-5"
                  aria-label={t("openReport", {
                    reporter: report.reporterOrganization.name,
                    counterpart: report.counterpartOrganization.name,
                  })}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-heading text-base leading-snug font-semibold">
                          {report.reporterOrganization.name}
                          <span className="px-1.5 text-muted-foreground">
                            →
                          </span>
                          {report.counterpartOrganization.name}
                        </h3>
                        <DealReportStatusBadge status={report.status} />
                        <DealInvoiceStatusBadge status={report.invoiceStatus} />
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {listing
                          ? t(`listingKinds.${listingKind}`, {
                              title: listing.title,
                            })
                          : t("listingUnavailable")}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
                      <p className="font-heading text-lg leading-none font-semibold tabular-nums">
                        {formatMoney(
                          Number(report.amount),
                          report.currency,
                          locale,
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {t("commissionValue", {
                          amount: formatMoney(
                            Number(report.commissionAmount),
                            report.currency,
                            locale,
                          ),
                          rate: formatPercent(
                            Number(report.commissionRate),
                            locale,
                          ),
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
                    <p>
                      {t("closedOn", {
                        date: formatDate(report.closedAt.toISOString(), locale),
                      })}
                    </p>
                    <p>
                      {t("reportedOn", {
                        date: formatDate(
                          report.createdAt.toISOString(),
                          locale,
                        ),
                      })}
                    </p>
                    {report.invoiceNumber ? (
                      <Badge variant="outline">
                        {t("invoiceNumberShort", {
                          number: report.invoiceNumber,
                        })}
                      </Badge>
                    ) : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
