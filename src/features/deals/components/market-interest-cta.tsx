"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { RequestIntroductionCta } from "@/features/deals/components/request-introduction-cta";
import type { IntroRequestTarget } from "@/features/deals/types";
import { trpc } from "@/lib/trpc/react";

type Props = {
  /** Counterpart listing and organization shown on the market detail. */
  target: IntroRequestTarget;
};

/**
 * CTA de interesse no detalhe de uma listagem do mercado. O servidor devolve
 * a melhor publicação ativa do requerente, quando existe, apenas para
 * contexto; não é um requisito para pedir a introdução.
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
        {t("interestLoading")}
      </Button>
    );
  }

  const data = query.data;

  if (data.isOwnListing) {
    return <p className="text-sm text-muted-foreground">{t("ownListing")}</p>;
  }

  return (
    <RequestIntroductionCta
      target={target}
      ownListing={
        data.ownListing ? { ...data.ownListing, active: true } : undefined
      }
      triggerLabel={t("interestCta")}
    />
  );
}

export { MarketInterestCta };
