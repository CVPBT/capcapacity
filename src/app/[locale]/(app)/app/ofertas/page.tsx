import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";

export default async function MyOffersPage() {
  const t = await getTranslations("Listings");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("myOffers")}</h1>
        <Link href="/app/ofertas/nova" className="text-sm underline">
          {t("newOffer")}
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="h-24 animate-pulse rounded-md bg-neutral-100" />
        }
      >
        <OffersList />
      </Suspense>
    </div>
  );
}

async function OffersList() {
  const t = await getTranslations("Listings");
  const caller = await createCaller();
  const offers = await caller.offer.listMine().catch(() => []);

  if (offers.length === 0) {
    return <p className="text-sm text-neutral-600">{t("empty")}</p>;
  }

  return (
    <ul className="flex flex-col gap-2">
      {offers.map((offer) => (
        <li key={offer.id} className="rounded-md border p-3">
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium">{offer.title}</span>
            <span className="text-xs text-neutral-500">{offer.status}</span>
          </div>
          <p className="text-sm text-neutral-500">{offer.category.name}</p>
        </li>
      ))}
    </ul>
  );
}
