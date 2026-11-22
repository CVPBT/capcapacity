"use client";

import { cn } from "cn";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import PublicListings from "@/features/listings/components/public-listings";

type MarketTab = "offers" | "needs";

const tabs: Array<{ id: MarketTab; key: MarketTab }> = [
  { id: "offers", key: "offers" },
  { id: "needs", key: "needs" },
];

export default function MarketTabs() {
  const t = useTranslations("Market");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const requestedTab = searchParams.get("tab");
  const active: MarketTab = requestedTab === "needs" ? "needs" : "offers";

  function selectTab(tab: MarketTab) {
    if (tab === active) {
      return;
    }

    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  }

  function onKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const lastIndex = tabs.length - 1;
    let nextIndex: number | null = null;

    switch (event.key) {
      case "ArrowRight":
        nextIndex = index === lastIndex ? 0 : index + 1;
        break;
      case "ArrowLeft":
        nextIndex = index === 0 ? lastIndex : index - 1;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = lastIndex;
        break;
      default:
        return;
    }

    event.preventDefault();
    const nextTab = tabs[nextIndex];
    tabRefs.current[nextIndex]?.focus();
    selectTab(nextTab.id);
  }

  return (
    <div className="flex flex-col gap-6">
      <div
        role="tablist"
        aria-label={t("tabsLabel")}
        className="flex flex-wrap items-center gap-1 border-b border-border pb-3"
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(node) => {
              tabRefs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`market-tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls="market-panel"
            tabIndex={active === tab.id ? 0 : -1}
            onClick={() => selectTab(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/35 focus-visible:outline-none",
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
        {active === "offers" ? <PublicListings kind="offer" /> : null}
        {active === "needs" ? <PublicListings kind="need" /> : null}
      </div>
    </div>
  );
}
