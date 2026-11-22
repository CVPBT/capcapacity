import { FilePlus2, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import ArchiveButton from "@/features/listings/components/archive-button";
import { ListingSkeleton } from "@/features/listings/components/listing-skeleton";
import { ListingStatusBadge } from "@/features/listings/components/listing-status-badge";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";
import { FREE_PLAN_LIMITS } from "@/server/modules/billing/limits";

export default function MyOffersPage() {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<OffersFallback />}>
        <OffersContent />
      </Suspense>
    </div>
  );
}

async function OffersContent() {
  const t = await getTranslations("Listings");
  const caller = await createCaller();
  const offers = await caller.offer.listMine().catch(() => []);
  const used = offers.filter((offer) => offer.status !== "ARCHIVED").length;
  const limit = FREE_PLAN_LIMITS.listingsPerKind;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-h3">{t("myOffers")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("quota", { used, limit })}
          </p>
        </div>
        <Link
          href="/company/publish"
          className={buttonVariants({ size: "sm" })}
        >
          <Plus aria-hidden="true" className="size-3.5" />
          {t("publishCta")}
        </Link>
      </div>

      {offers.length === 0 ? (
        <EmptyState
          icon={FilePlus2}
          title={t("emptyTitle")}
          description={t("empty")}
          action={
            <Link
              href="/company/publish"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {t("publishCta")}
            </Link>
          }
        />
      ) : (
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
              {offer.status === "ARCHIVED" ? (
                <span className="text-sm text-muted-foreground">
                  {t("archivedReadOnly")}
                </span>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    href={`/company/offers/${offer.id}/edit`}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    {t("edit")}
                  </Link>
                  <ArchiveButton
                    kind="offer"
                    id={offer.id}
                    title={offer.title}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function OffersFallback() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-4 w-28" />
        </div>
        <Skeleton className="h-8 w-24" />
      </div>
      <ListingSkeleton count={3} />
    </div>
  );
}
