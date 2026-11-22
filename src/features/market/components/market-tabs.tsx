"use client";

import { cn } from "cn";
import { LogIn } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import PublicListings from "@/features/listings/components/public-listings";
import DiscoverMatches from "@/features/matching/components/discover-matches";
import { Link } from "@/i18n/navigation";

type MarketTab = "forYou" | "offers" | "needs";

const tabs: Array<{ id: MarketTab; key: "forYou" | "offers" | "needs" }> = [
  { id: "forYou", key: "forYou" },
  { id: "offers", key: "offers" },
  { id: "needs", key: "needs" },
];

export default function MarketTabs({
  authenticated,
}: {
  authenticated: boolean;
}) {
  const t = useTranslations("Market");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const [active, setActive] = useState<MarketTab>(
    requestedTab === "offers" || requestedTab === "needs"
      ? requestedTab
      : authenticated
        ? "forYou"
        : "offers",
  );

  function selectTab(tab: MarketTab) {
    setActive(tab);

    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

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
            onClick={() => selectTab(tab.id)}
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
        {active === "forYou" && authenticated ? <DiscoverMatches /> : null}
        {active === "forYou" && !authenticated ? <GuestForYou /> : null}
        {active === "offers" ? <PublicListings kind="offer" /> : null}
        {active === "needs" ? <PublicListings kind="need" /> : null}
      </div>
    </div>
  );
}

function GuestForYou() {
  const t = useTranslations("Market");

  return (
    <div className="flex max-w-[65ch] flex-col gap-3 rounded-lg border border-border bg-surface p-6">
      <span className="grid size-10 place-items-center rounded-md bg-surface-subtle text-muted-foreground">
        <LogIn aria-hidden="true" className="size-5" />
      </span>
      <h2 className="text-h3">{t("forYouGuestTitle")}</h2>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {t("forYouGuestBody")}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href="/sign-in" className={buttonVariants({ size: "sm" })}>
          {t("forYouGuestSignIn")}
        </Link>
        <Link
          href="/sign-up"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {t("forYouGuestSignUp")}
        </Link>
      </div>
    </div>
  );
}
