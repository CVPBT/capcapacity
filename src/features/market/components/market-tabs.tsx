"use client";

import { useSearchParams } from "next/navigation";
import PublicListings from "@/features/listings/components/public-listings";

export default function MarketTabs() {
  const searchParams = useSearchParams();
  const active = searchParams.get("tab") === "needs" ? "needs" : "offers";

  return (
    <div>
      {active === "offers" ? <PublicListings kind="offer" /> : null}
      {active === "needs" ? <PublicListings kind="need" /> : null}
    </div>
  );
}
