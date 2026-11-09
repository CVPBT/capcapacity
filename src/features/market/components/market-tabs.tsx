"use client";

import { cn } from "cn";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import PublicListings from "@/features/listings/components/public-listings";
import DiscoverMatches from "@/features/matching/components/discover-matches";

type MarketTab = "forYou" | "offers" | "needs";

const tabs: Array<{ id: MarketTab; key: "forYou" | "offers" | "needs" }> = [
  { id: "forYou", key: "forYou" },
  { id: "offers", key: "offers" },
  { id: "needs", key: "needs" },
];

export default function MarketTabs() {
  const t = useTranslations("Market");
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const [active, setActive] = useState<MarketTab>(
    requestedTab === "offers" || requestedTab === "needs"
      ? requestedTab
      : "forYou",
  );

  return (
    <div className="flex flex-col gap-6">
      <div
        role="tablist"
        aria-label={t("tabsLabel")}
        className="flex flex-wrap items-center gap-1 border-b border-border pb-3"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`market-tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls="market-panel"
            onClick={() => setActive(tab.id)}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              active === tab.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-surface-subtle hover:text-foreground",
            )}
          >
            {t(tab.key)}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id="market-panel"
        aria-labelledby={`market-tab-${active}`}
      >
        {active === "forYou" ? <DiscoverMatches /> : null}
        {active === "offers" ? <PublicListings kind="offer" /> : null}
        {active === "needs" ? <PublicListings kind="need" /> : null}
      </div>
    </div>
  );
}
