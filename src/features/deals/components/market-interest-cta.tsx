"use client";

import { useTranslations } from "next-intl";
import { Button, buttonVariants } from "@/components/ui/button";
import { RequestIntroductionCta } from "@/features/deals/components/request-introduction-cta";
import type { IntroRequestTarget } from "@/features/deals/types";
import { Link } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

type Props = {
  /** Counterpart listing and organization shown on the market detail. */
  target: IntroRequestTarget;
};

/**
 * CTA de interesse no detalhe de uma listagem do mercado. O servidor decide
 * se a empresa pode pedir a introdução e qual a sua melhor publicação ativa.
 * Sem uma publicação ativa do tipo oposto, explica como criar uma.
 */
function MarketInterestCta({ target }: Props) {
  const t = useTranslations("Deals.listingContact");
  const query = trpc.intro.requestContext.useQuery(
    target.listing.kind === "offer"
      ? { offerId: target.listing.id }
      : { needId: target.listing.id },
  );

  if (query.isPending || !query.data) {
    return (
      <Button type="button" size="lg" disabled className="w-full">
        {t("interestCta")}
      </Button>
    );
  }

  const data = query.data;

  if (data.isOwnListing) {
    return <p className="text-sm text-muted-foreground">{t("ownListing")}</p>;
  }

  if (data.canRequest && data.ownListing) {
    return (
      <RequestIntroductionCta
        target={target}
        ownListing={data.ownListing}
        triggerLabel={t("interestCta")}
      />
    );
  }

  return (
    <div className="rounded-lg border border-border bg-surface-subtle p-4">
      <p className="text-sm font-medium text-foreground">
        {t("noListingTitle")}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {t("noListingBody")}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          href="/company/offers/new"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {t("createOffer")}
        </Link>
        <Link
          href="/company/needs/new"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {t("createNeed")}
        </Link>
      </div>
    </div>
  );
}

export { MarketInterestCta };
