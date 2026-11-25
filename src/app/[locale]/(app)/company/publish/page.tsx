import { ArrowRight, Package, Search } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { ListingQuota } from "@/features/listings/components/listing-quota";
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

      <section className="border-y border-border">
        <PublishRow
          index="01"
          icon={Package}
          tone="availability"
          title={t("publishOfferTitle")}
          description={t("publishOfferBody")}
          used={usedOffers}
          limit={limit}
          quotaLabel={t("quota", { used: usedOffers, limit })}
          cta={t("publishOfferCta")}
          href="/company/offers/new"
        />
        <PublishRow
          index="02"
          icon={Search}
          tone="demand"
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
  index,
  icon: Icon,
  tone,
  title,
  description,
  used,
  limit,
  quotaLabel,
  cta,
  href,
  border = false,
}: {
  index: string;
  icon: typeof Package;
  tone: "availability" | "demand";
  title: string;
  description: string;
  used: number;
  limit: number;
  quotaLabel: string;
  cta: string;
  href: string;
  border?: boolean;
}) {
  return (
    <div
      className={
        border
          ? "grid gap-5 border-t border-border py-6 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start sm:gap-6"
          : "grid gap-5 py-6 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start sm:gap-6"
      }
    >
      <div className="flex items-center gap-3 sm:flex-col sm:items-start sm:gap-3">
        <span
          aria-hidden="true"
          className="font-heading text-sm font-semibold text-muted-foreground tabular-nums"
        >
          {index}
        </span>
        <span
          className={
            tone === "availability"
              ? "grid size-10 shrink-0 place-items-center rounded-md border border-accent/40 bg-accent-subtle text-accent-foreground"
              : "grid size-10 shrink-0 place-items-center rounded-md border border-primary/25 bg-primary/10 text-primary"
          }
        >
          <Icon aria-hidden="true" className="size-5" strokeWidth={1.5} />
        </span>
      </div>

      <div className="min-w-0">
        <h3 className="text-h3">{title}</h3>
        <p className="mt-1.5 max-w-[58ch] text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
        <div className="mt-4">
          <ListingQuota used={used} limit={limit} label={quotaLabel} />
        </div>
      </div>

      <div className="flex items-center sm:justify-end">
        <Link
          href={href}
          className={buttonVariants({ size: "sm", className: "shrink-0" })}
        >
          {cta}
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}
