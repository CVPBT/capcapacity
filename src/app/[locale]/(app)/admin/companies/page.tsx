import { Building2 } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { requirePlatformAdmin } from "@/server/auth/platform-admin";
import { getPrisma } from "@/server/db/client";
import {
  ADMIN_COMPANIES_PAGE_SIZE,
  listAdminCompanies,
} from "@/server/modules/admin/companies";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string | string[];
    page?: string | string[];
  }>;
};

export const instant = false;

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function parsePage(value: string | undefined) {
  const parsed = Number.parseInt(value ?? "", 10);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

function pageHref(query: string, page: number) {
  const params = new URLSearchParams();

  if (query) {
    params.set("q", query);
  }

  if (page > 1) {
    params.set("page", String(page));
  }

  const search = params.toString();

  return search ? `/admin/companies?${search}` : "/admin/companies";
}

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Admin.companies" });

  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

export default async function AdminCompaniesPage({
  params,
  searchParams,
}: Props) {
  const { locale } = await params;
  await requirePlatformAdmin(locale);

  const t = await getTranslations("Admin.companies");
  const format = await getFormatter();
  const filters = await searchParams;
  const query = (firstValue(filters.q) ?? "").trim();
  const requestedPage = parsePage(firstValue(filters.page));
  const result = await listAdminCompanies({
    db: getPrisma(),
    query,
    page: requestedPage,
    pageSize: ADMIN_COMPANIES_PAGE_SIZE,
  });

  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} titleAs="h2" />

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Building2
              aria-hidden="true"
              className="size-4"
              strokeWidth={1.75}
            />
            <p>{t("resultCount", { count: result.total })}</p>
          </div>

          <form
            method="get"
            className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
          >
            <label htmlFor="admin-company-search" className="sr-only">
              {t("searchLabel")}
            </label>
            <Input
              id="admin-company-search"
              name="q"
              type="search"
              defaultValue={query}
              placeholder={t("searchPlaceholder")}
              className="w-full sm:w-72"
            />
            <button
              type="submit"
              className={buttonVariants({ variant: "outline" })}
            >
              {t("search")}
            </button>
            {query ? (
              <Link
                href="/admin/companies"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                {t("clearSearch")}
              </Link>
            ) : null}
          </form>
        </div>

        {result.items.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface px-4 py-6 text-sm text-muted-foreground">
            {t("empty")}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {result.items.map((item) => (
              <li
                key={item.id}
                className="grid gap-4 px-4 py-4 md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.7fr)_repeat(3,minmax(0,0.7fr))] md:items-center"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <Link
                    href={`/admin/companies/${item.id}`}
                    className="w-fit font-medium underline-offset-4 hover:underline"
                  >
                    {item.name}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">
                    {item.slug}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.metadata.sector ?? t("sectorUnknown")} ·{" "}
                    {item.metadata.companySize ?? t("sizeUnknown")}
                  </p>
                </div>

                <div className="flex flex-col gap-1">
                  <Badge
                    variant={
                      item.contractStatus === "active" ? "success" : "warning"
                    }
                    className="w-fit"
                  >
                    {item.contractStatus === "active"
                      ? t("contractActive")
                      : t("contractMissing")}
                  </Badge>
                  {item.contract ? (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {t("contractVersion", {
                        version: item.contract.termsVersion,
                      })}{" "}
                      ·{" "}
                      {format.dateTime(item.contract.acceptedAt, {
                        dateStyle: "medium",
                      })}
                      <br />
                      {t("signedBy", { name: item.contract.acceptedBy.name })}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {t("currentTerms", {
                        version: result.currentTermsVersion,
                      })}
                    </p>
                  )}
                </div>

                <CompanyCount label={t("members")} value={item.memberCount} />
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                    {t("listings")}
                  </span>
                  <p className="text-sm tabular-nums">
                    {t("activeOffersShort", { count: item.activeOffers })}
                  </p>
                  <p className="text-sm tabular-nums">
                    {t("activeNeedsShort", { count: item.activeNeeds })}
                  </p>
                </div>
                <CompanyCount
                  label={t("created")}
                  value={format.dateTime(item.createdAt, {
                    dateStyle: "medium",
                  })}
                />
              </li>
            ))}
          </ul>
        )}

        {result.totalPages > 1 ? (
          <nav
            aria-label={t("paginationLabel")}
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <p className="text-xs text-muted-foreground">
              {t("pageOf", {
                page: result.page,
                total: result.totalPages,
              })}
            </p>
            <div className="flex items-center gap-2">
              {result.page > 1 ? (
                <Link
                  href={pageHref(query, result.page - 1)}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  {t("previous")}
                </Link>
              ) : null}
              {result.page < result.totalPages ? (
                <Link
                  href={pageHref(query, result.page + 1)}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  {t("next")}
                </Link>
              ) : null}
            </div>
          </nav>
        ) : null}
      </section>
    </div>
  );
}

function CompanyCount({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </span>
      <span className="text-sm tabular-nums">{value}</span>
    </div>
  );
}
