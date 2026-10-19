import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import ArchiveButton from "@/features/listings/components/archive-button";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";

export default async function MyOffersPage() {
  const t = await getTranslations("Listings");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("myOffers")}</h1>
        <Link href="/app/offers/new" className="text-sm underline">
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
        <li
          key={offer.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3"
        >
          <div>
            <span className="font-medium">{offer.title}</span>
            <p className="text-sm text-neutral-500">
              {offer.category.name} ·{" "}
              <span className="text-xs">{offer.status}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/app/offers/${offer.id}/edit`}
              className="text-sm underline"
            >
              {t("edit")}
            </Link>
            <ArchiveButton kind="offer" id={offer.id} />
          </div>
        </li>
      ))}
    </ul>
  );
}
