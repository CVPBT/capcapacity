import { FilePlus2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import ArchiveButton from "@/features/listings/components/archive-button";
import { ListingSkeleton } from "@/features/listings/components/listing-skeleton";
import { ListingStatusBadge } from "@/features/listings/components/listing-status-badge";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";

export default async function MyOffersPage() {
  const t = await getTranslations("Listings");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-h3">{t("myOffers")}</h2>
        <Link
          href="/company/offers/new"
          className={buttonVariants({ size: "sm" })}
        >
          {t("newOffer")}
        </Link>
      </div>

      <Suspense fallback={<ListingSkeleton count={3} />}>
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
    return (
      <EmptyState
        icon={FilePlus2}
        title={t("emptyTitle")}
        description={t("empty")}
        action={
          <Link
            href="/company/offers/new"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {t("newOffer")}
          </Link>
        }
      />
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {offers.map((offer) => (
        <li
          key={offer.id}
          className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface p-4 shadow-xs transition-colors hover:border-border-strong"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{offer.title}</span>
              <ListingStatusBadge status={offer.status} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {offer.category.name}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/company/offers/${offer.id}/edit`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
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
