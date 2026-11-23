import { ArrowRight, Package, Search } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";
import { FREE_PLAN_LIMITS } from "@/server/modules/billing/limits";

// A quota vem da sessão/organização ativa; a página não pode ser pré-renderizada
// estaticamente.
export const instant = false;

export default async function PublishPage() {
  const t = await getTranslations("Listings");
  const caller = await createCaller();
  const [offers, needs] = await Promise.all([
    caller.offer.listMine().catch(() => []),
    caller.need.listMine().catch(() => []),
  ]);

  const limit = FREE_PLAN_LIMITS.listingsPerKind;
  const usedOffers = offers.filter(
    (offer) => offer.status !== "ARCHIVED",
  ).length;
  const usedNeeds = needs.filter((need) => need.status !== "ARCHIVED").length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t("publishEyebrow")}
        title={t("publishTitle")}
        description={t("publishSubtitle")}
        titleAs="h2"
      />

      <section className="overflow-hidden rounded-lg border border-border bg-surface">
        <PublishRow
          icon={Package}
          title={t("publishOfferTitle")}
          description={t("publishOfferBody")}
          used={usedOffers}
          limit={limit}
          quotaLabel={t("quota", { used: usedOffers, limit })}
          cta={t("publishOfferCta")}
          href="/company/offers/new"
        />
        <PublishRow
          icon={Search}
          title={t("publishNeedTitle")}
          description={t("publishNeedBody")}
          used={usedNeeds}
          limit={limit}
          quotaLabel={t("quota", { used: usedNeeds, limit })}
          cta={t("publishNeedCta")}
          href="/company/needs/new"
          border
        />
      </section>
    </div>
  );
}

function PublishRow({
  icon: Icon,
  title,
  description,
  used,
  limit,
  quotaLabel,
  cta,
  href,
  border = false,
}: {
  icon: typeof Package;
  title: string;
  description: string;
  used: number;
  limit: number;
  quotaLabel: string;
  cta: string;
  href: string;
  border?: boolean;
}) {
  const percentage = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;

  return (
    <div
      className={
        border
          ? "flex flex-col gap-4 border-t border-border p-5 sm:flex-row sm:items-center sm:gap-6"
          : "flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:gap-6"
      }
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-md border border-border bg-surface-subtle text-muted-foreground">
        <Icon aria-hidden="true" className="size-5" strokeWidth={1.5} />
      </span>

      <div className="min-w-0 flex-1">
        <h2 className="text-h3">{title}</h2>
        <p className="mt-1 max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
        <div className="mt-3 flex max-w-xs items-center gap-3">
          <span className="h-1 flex-1 overflow-hidden rounded-sm bg-surface-subtle">
            <span
              className="block h-full bg-primary"
              style={{ width: `${percentage}%` }}
            />
          </span>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {quotaLabel}
          </span>
        </div>
      </div>

      <Link
        href={href}
        className={buttonVariants({ size: "sm", className: "shrink-0" })}
      >
        {cta}
        <ArrowRight aria-hidden="true" className="size-3.5" />
      </Link>
    </div>
  );
}
