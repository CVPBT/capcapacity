import { ArrowRight, Package, Search } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
      <div className="flex flex-col gap-1">
        <p className="label-tech">{t("publishEyebrow")}</p>
        <h2 className="text-h3">{t("publishTitle")}</h2>
        <p className="max-w-[60ch] text-sm text-muted-foreground">
          {t("publishSubtitle")}
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <CardHeader>
            <span className="mb-1 grid size-10 place-items-center rounded-md border border-border bg-surface-subtle text-muted-foreground">
              <Package
                aria-hidden="true"
                className="size-5"
                strokeWidth={1.5}
              />
            </span>
            <CardTitle>{t("publishOfferTitle")}</CardTitle>
            <CardDescription>{t("publishOfferBody")}</CardDescription>
          </CardHeader>
          <CardFooter className="flex-wrap justify-between gap-3">
            <span className="text-sm text-muted-foreground">
              {t("quota", { used: usedOffers, limit })}
            </span>
            <Link
              href="/company/offers/new"
              className={buttonVariants({ size: "sm" })}
            >
              {t("publishOfferCta")}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <span className="mb-1 grid size-10 place-items-center rounded-md border border-border bg-surface-subtle text-muted-foreground">
              <Search aria-hidden="true" className="size-5" strokeWidth={1.5} />
            </span>
            <CardTitle>{t("publishNeedTitle")}</CardTitle>
            <CardDescription>{t("publishNeedBody")}</CardDescription>
          </CardHeader>
          <CardFooter className="flex-wrap justify-between gap-3">
            <span className="text-sm text-muted-foreground">
              {t("quota", { used: usedNeeds, limit })}
            </span>
            <Link
              href="/company/needs/new"
              className={buttonVariants({ size: "sm" })}
            >
              {t("publishNeedCta")}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
