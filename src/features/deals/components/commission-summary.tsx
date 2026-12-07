import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { formatMoney, formatPercent } from "@/features/deals/format";
import type { DealDetail } from "@/features/deals/types";

type Props = {
  deal: DealDetail;
};

/**
 * Commission summary used in the deal header. The rate is a snapshot stored
 * on the deal; minimum/maximum come from the policy applied when the terms
 * were accepted.
 */
function CommissionSummary({ deal }: Props) {
  const t = useTranslations("Deals.deal.commission");
  const locale = useLocale();
  const headingId = useId();
  const net = Math.max(deal.amount - deal.commissionAmount, 0);

  return (
    <section
      aria-labelledby={headingId}
      className="border-t border-border bg-surface-subtle/60 px-5 py-4 sm:px-6"
    >
      <h2 id={headingId} className="label-tech">
        {t("title")}
      </h2>

      <dl className="mt-3 grid gap-4 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted-foreground">{t("dealValue")}</dt>
          <dd className="mt-0.5 text-lg font-semibold tracking-[-0.01em] text-foreground tabular-nums">
            {formatMoney(deal.amount, deal.currency, locale)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            {t("commissionWithRate", {
              rate: formatPercent(deal.commissionRate, locale),
            })}
          </dt>
          <dd className="mt-0.5 text-lg font-semibold tracking-[-0.01em] text-foreground tabular-nums">
            {formatMoney(deal.commissionAmount, deal.currency, locale)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            {t("netToSupplier")}
          </dt>
          <dd className="mt-0.5 text-lg font-semibold tracking-[-0.01em] text-foreground tabular-nums">
            {formatMoney(net, deal.currency, locale)}
          </dd>
        </div>
      </dl>

      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        {t("note", {
          minimum: formatMoney(
            deal.commissionPolicy.minimum,
            deal.currency,
            locale,
          ),
          maximum: formatMoney(
            deal.commissionPolicy.maximum,
            deal.currency,
            locale,
          ),
        })}
      </p>
    </section>
  );
}

export { CommissionSummary };
