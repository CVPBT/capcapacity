import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { AdminDealSummary } from "@/features/admin/deals/presenters";
import { DealStatusBadge } from "@/features/deals/components/deal-status-badge";
import {
  formatDate,
  formatMoney,
  formatPercent,
} from "@/features/deals/format";
import type { PaymentStatus } from "@/features/deals/types";
import { Link } from "@/i18n/navigation";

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
  deals: AdminDealSummary[];
};

function AdminDealList({ deals }: Props) {
  const t = useTranslations("AdminDeals");
  const tPayment = useTranslations("AdminDeals.paymentStatus");
  const locale = useLocale();

  if (deals.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border-strong bg-surface p-6">
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {deals.map((deal) => (
        <li key={deal.id}>
          <article className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-heading text-lg leading-snug font-semibold text-balance">
                  <Link
                    href={`/admin/deals/${deal.id}`}
                    className="underline-offset-4 hover:text-primary hover:underline"
                  >
                    {deal.title}
                  </Link>
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("parties", {
                    buyer: deal.buyerOrganization.name,
                    supplier: deal.supplierOrganization.name,
                  })}
                </p>
              </div>
              <DealStatusBadge status={deal.status} />
            </div>

            <dl className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <dt className="label-tech">{t("amount")}</dt>
                <dd className="mt-1 text-sm font-semibold text-foreground tabular-nums">
                  {formatMoney(deal.amount, deal.currency, locale)}
                </dd>
              </div>
              <div>
                <dt className="label-tech">{t("commission")}</dt>
                <dd className="mt-1 text-sm text-foreground tabular-nums">
                  {formatMoney(deal.commissionAmount, deal.currency, locale)}
                  <span className="text-muted-foreground">
                    {" · "}
                    {formatPercent(deal.commissionRate, locale)}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="label-tech">{t("milestones")}</dt>
                <dd className="mt-1 text-sm text-foreground">
                  {t("milestonesProgress", {
                    released: deal.milestones.released,
                    total: deal.milestones.total,
                  })}
                </dd>
              </div>
              <div>
                <dt className="label-tech">{t("payment")}</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      PAYMENT_STATUS_VARIANTS[deal.milestones.paymentStatus]
                    }
                  >
                    {tPayment(deal.milestones.paymentStatus)}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {t("createdOn", {
                      date: formatDate(deal.createdAt, locale),
                    })}
                  </span>
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex justify-end">
              <Link
                href={`/admin/deals/${deal.id}`}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("open")}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
          </article>
        </li>
      ))}
    </ul>
  );
}

export { AdminDealList };
