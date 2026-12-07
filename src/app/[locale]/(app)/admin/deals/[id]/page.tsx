import { TRPCError } from "@trpc/server";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { AdminDealPayments } from "@/features/admin/deals/components/admin-deal-payments";
import { AdminDealTimeline } from "@/features/admin/deals/components/admin-deal-timeline";
import {
  type AdminDealDetail,
  toAdminDealDetail,
} from "@/features/admin/deals/presenters";
import { DealStatusBadge } from "@/features/deals/components/deal-status-badge";
import {
  formatDate,
  formatMoney,
  formatPercent,
  initials,
} from "@/features/deals/format";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";
import { requirePlatformAdmin } from "@/server/auth/platform-admin";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

type Caller = Awaited<ReturnType<typeof createCaller>>;

export const instant = false;

async function loadDeal(caller: Caller, id: string) {
  try {
    return await caller.admin.deals.get({ id });
  } catch (error) {
    if (
      error instanceof TRPCError &&
      (error.code === "NOT_FOUND" ||
        error.code === "FORBIDDEN" ||
        error.code === "UNAUTHORIZED")
    ) {
      notFound();
    }

    throw error;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "AdminDeals" });

  return {
    title: t("detailMetaTitle"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminDealDetailPage({ params }: Props) {
  const { locale, id } = await params;
  await requirePlatformAdmin(locale);
  const t = await getTranslations("AdminDeals");
  const caller = await createCaller();
  const dto = await loadDeal(caller, id);
  const deal = toAdminDealDetail(dto);
  const net = Math.max(deal.amount - deal.commissionAmount, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href="/admin/deals"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t("backToList")}
        </Link>

        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-h2 text-balance">{deal.title}</h2>
          <DealStatusBadge status={deal.status} />
        </div>

        <p className="text-sm text-muted-foreground">
          {t("detailSubtitle", { id: deal.id })}
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <BusinessCard deal={deal} locale={locale} />
          <AdminDealPayments
            dealId={deal.id}
            dealStatus={deal.status}
            currency={deal.currency}
            milestones={deal.milestones.items}
          />
          <AdminDealTimeline events={deal.events} />
        </div>

        <div className="flex flex-col gap-6">
          <CommissionCard deal={deal} net={net} locale={locale} />
          <TermsCard deal={deal} locale={locale} />
          <InvoicesCard deal={deal} locale={locale} />
        </div>
      </div>
    </div>
  );
}

async function BusinessCard({
  deal,
  locale,
}: {
  deal: AdminDealDetail;
  locale: string;
}) {
  const t = await getTranslations("AdminDeals");

  return (
    <section className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6">
      <div className="flex max-w-[65ch] flex-col gap-1 border-b border-border pb-4">
        <h2 className="text-h3">{t("businessTitle")}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t("businessDescription")}
        </p>
      </div>

      <div className="grid gap-4 pt-4 sm:grid-cols-2">
        <Party name={deal.buyerOrganization.name} role={t("buyerRole")} />
        <Party name={deal.supplierOrganization.name} role={t("supplierRole")} />
      </div>

      <dl className="mt-5 grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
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
          <dd className="mt-1 text-sm text-foreground">{deal.currency}</dd>
        </div>
        <div>
          <dt className="label-tech">{t("dealReference")}</dt>
          <dd className="mt-1 font-mono text-xs break-all text-muted-foreground">
            {deal.id}
          </dd>
        </div>
        <div>
          <dt className="label-tech">{t("created")}</dt>
          <dd className="mt-1 text-sm text-foreground">
            {formatDate(deal.createdAt, locale)}
          </dd>
        </div>
        <div>
          <dt className="label-tech">{t("updated")}</dt>
          <dd className="mt-1 text-sm text-foreground">
            {formatDate(deal.updatedAt, locale)}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function Party({ name, role }: { name: string; role: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-md bg-primary text-xs font-semibold text-primary-foreground"
      >
        {initials(name)}
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{role}</p>
        <p className="truncate text-base font-semibold text-foreground">
          {name}
        </p>
      </div>
    </div>
  );
}

async function CommissionCard({
  deal,
  net,
  locale,
}: {
  deal: AdminDealDetail;
  net: number;
  locale: string;
}) {
  const t = await getTranslations("AdminDeals");

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 shadow-xs">
      <div className="border-b border-border pb-3">
        <h2 className="text-h3">{t("commissionTitle")}</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {t("commissionDescription")}
        </p>
      </div>

      <dl className="flex flex-col gap-2 text-sm">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">{t("commissionRate")}</dt>
          <dd className="font-medium text-foreground tabular-nums">
            {formatPercent(deal.commissionRate, locale)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">{t("commissionAmount")}</dt>
          <dd className="font-medium text-foreground tabular-nums">
            {formatMoney(deal.commissionAmount, deal.currency, locale)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2 border-t border-border pt-2">
          <dt className="text-muted-foreground">{t("netToSupplier")}</dt>
          <dd className="font-semibold text-foreground tabular-nums">
            {formatMoney(net, deal.currency, locale)}
          </dd>
        </div>
      </dl>

      <p className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
        {t("commissionNote")}
      </p>
    </section>
  );
}

async function TermsCard({
  deal,
  locale,
}: {
  deal: AdminDealDetail;
  locale: string;
}) {
  const t = await getTranslations("AdminDeals");

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <h2 className="text-h3">{t("termsTitle")}</h2>
        {deal.termsAcceptedAt ? (
          <Badge variant="success">{t("termsAccepted")}</Badge>
        ) : (
          <Badge variant="warning">{t("termsPendingBadge")}</Badge>
        )}
      </div>

      <dl className="flex flex-col gap-2 text-sm">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">{t("termsVersionLabel")}</dt>
          <dd className="font-medium text-foreground">
            {deal.termsVersion ?? t("notProvided")}
          </dd>
        </div>
      </dl>

      <ul className="flex flex-col gap-2 border-t border-border pt-3 text-sm">
        <TermState
          organizationName={deal.buyerOrganization.name}
          acceptedAt={deal.buyerTermsAcceptedAt}
          locale={locale}
        />
        <TermState
          organizationName={deal.supplierOrganization.name}
          acceptedAt={deal.supplierTermsAcceptedAt}
          locale={locale}
        />
      </ul>

      {deal.termsAcceptedAt ? (
        <p className="text-xs text-muted-foreground">
          {t("termsBothAccepted", {
            date: formatDate(deal.termsAcceptedAt, locale),
          })}
        </p>
      ) : (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("termsWaiting")}
        </p>
      )}
    </section>
  );
}

async function TermState({
  organizationName,
  acceptedAt,
  locale,
}: {
  organizationName: string;
  acceptedAt: string | null;
  locale: string;
}) {
  const t = await getTranslations("AdminDeals");

  return (
    <li className="flex flex-col gap-0.5">
      <span className="font-medium text-foreground">{organizationName}</span>
      <span className="text-xs text-muted-foreground">
        {acceptedAt
          ? t("partyAcceptedOn", {
              date: formatDate(acceptedAt, locale),
            })
          : t("partyPending")}
      </span>
    </li>
  );
}

const INVOICE_STATUSES = new Set(["pending", "invoiced", "paid", "void"]);

function invoiceStatusLabel(
  status: string,
  t: (key: string) => string,
): string {
  const key = status.toLowerCase();
  return INVOICE_STATUSES.has(key) ? t(`invoiceStatus.${key}`) : status;
}

async function InvoicesCard({
  deal,
  locale,
}: {
  deal: AdminDealDetail;
  locale: string;
}) {
  const t = await getTranslations("AdminDeals");

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 shadow-xs">
      <h2 className="border-b border-border pb-3 text-h3">
        {t("invoicesTitle")}
      </h2>

      {deal.commissionInvoices.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("invoicesEmpty")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {deal.commissionInvoices.map((invoice) => (
            <li
              key={invoice.id}
              className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs text-foreground">
                  {invoice.number}
                </span>
                <Badge variant="outline">
                  {invoiceStatusLabel(invoice.status, t)}
                </Badge>
              </div>
              <p className="text-sm font-medium text-foreground tabular-nums">
                {formatMoney(invoice.amount, invoice.currency, locale)}
              </p>
              <p className="text-xs text-muted-foreground">
                {invoice.issuedAt
                  ? t("invoiceIssuedOn", {
                      date: formatDate(invoice.issuedAt, locale),
                    })
                  : t("notProvided")}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
