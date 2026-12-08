import { cn } from "cn";
import { FilePlus2, Plus, Search } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import ArchiveButton from "@/features/listings/components/archive-button";
import { ListingQuota } from "@/features/listings/components/listing-quota";
import { ListingSkeleton } from "@/features/listings/components/listing-skeleton";
import { ListingStatusBadge } from "@/features/listings/components/listing-status-badge";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";
import { FREE_PLAN_LIMITS } from "@/server/modules/billing/limits";

const statusRail: Record<string, string> = {
  ACTIVE: "bg-accent",
  PAUSED: "bg-warning",
  DRAFT: "bg-border-strong",
  ARCHIVED: "bg-border",
};

type Filter = "all" | "offer" | "need";

const FILTERS: Filter[] = ["all", "offer", "need"];

const filterKey: Record<Filter, "filterAll" | "filterOffers" | "filterNeeds"> =
  {
    all: "filterAll",
    offer: "filterOffers",
    need: "filterNeeds",
  };

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function PublicationsPage({ searchParams }: Props) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<PublicationsFallback />}>
        <PublicationsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PublicationsContent({ searchParams }: Props) {
  const t = await getTranslations("Listings");
  const caller = await createCaller();
  const [offers, needs] = await Promise.all([
    caller.offer.listMine().catch(() => []),
    caller.need.listMine().catch(() => []),
  ]);

  const rawType = (await searchParams).type;
  const filter: Filter =
    rawType === "offer" || rawType === "need" ? rawType : "all";

  const publications = [
    ...offers.map((offer) => ({
      kind: "offer" as const,
      id: offer.id,
      title: offer.title,
      status: offer.status,
      categoryName: offer.category.name,
      createdAt: offer.createdAt.getTime(),
    })),
    ...needs.map((need) => ({
      kind: "need" as const,
      id: need.id,
      title: need.title,
      status: need.status,
      categoryName: need.category.name,
      createdAt: need.createdAt.getTime(),
    })),
  ].sort((a, b) => b.createdAt - a.createdAt);

  const counts: Record<Filter, number> = {
    all: publications.length,
    offer: offers.length,
    need: needs.length,
  };

  const visible =
    filter === "all"
      ? publications
      : publications.filter((item) => item.kind === filter);

  const limit = FREE_PLAN_LIMITS.listingsPerKind;
  const usedOffers = offers.filter(
    (offer) => offer.status !== "ARCHIVED",
  ).length;
  const usedNeeds = needs.filter((need) => need.status !== "ARCHIVED").length;

  return (
    <>
      <PageHeader
        title={t("publicationsTitle")}
        description={t("publicationsSubtitle")}
        titleAs="h2"
        actions={
          <>
            <Link
              href="/company/offers/new"
              className={buttonVariants({ size: "sm" })}
            >
              <Plus aria-hidden="true" className="size-3.5" />
              {t("createOffer")}
            </Link>
            <Link
              href="/company/needs/new"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Plus aria-hidden="true" className="size-3.5" />
              {t("createNeed")}
            </Link>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <nav
          aria-label={t("publicationFiltersLabel")}
          className="inline-flex w-fit items-center gap-0.5 rounded-md border border-border bg-surface-subtle p-0.5"
        >
          {FILTERS.map((item) => {
            const active = filter === item;

            return (
              <Link
                key={item}
                href={
                  item === "all"
                    ? "/company/publications"
                    : `/company/publications?type=${item}`
                }
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 rounded-sm px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/35 focus-visible:outline-none",
                  active
                    ? "bg-surface text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t(filterKey[item])}
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid min-w-5 place-items-center rounded-full px-1 text-[0.6875rem] font-semibold tabular-nums",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "bg-border text-muted-foreground",
                  )}
                >
                  {counts[item]}
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <ListingQuota
            used={usedOffers}
            limit={limit}
            label={t("quotaOffers", { used: usedOffers, limit })}
          />
          <ListingQuota
            used={usedNeeds}
            limit={limit}
            label={t("quotaNeeds", { used: usedNeeds, limit })}
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={filter === "need" ? Search : FilePlus2}
          title={
            filter === "offer"
              ? t("emptyOfferTitle")
              : filter === "need"
                ? t("emptyNeedTitle")
                : t("emptyTitle")
          }
          description={
            filter === "offer"
              ? t("emptyOfferBody")
              : filter === "need"
                ? t("emptyNeedBody")
                : t("empty")
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link
                href="/company/offers/new"
                className={buttonVariants({ size: "sm" })}
              >
                <Plus aria-hidden="true" className="size-3.5" />
                {t("createOffer")}
              </Link>
              <Link
                href="/company/needs/new"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Plus aria-hidden="true" className="size-3.5" />
                {t("createNeed")}
              </Link>
            </div>
          }
        />
      ) : (
        <ul className="border-t border-border">
          {visible.map((publication) => (
            <li
              key={`${publication.kind}:${publication.id}`}
              className="grid gap-3 border-b border-border py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1 h-7 w-0.5 shrink-0 rounded-full",
                    statusRail[publication.status] ?? "bg-border",
                  )}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {publication.kind === "offer" ? (
                      <Badge variant="accent">{t("typeOffer")}</Badge>
                    ) : (
                      <Badge variant="outline">{t("typeNeed")}</Badge>
                    )}
                    <span className="text-sm font-medium">
                      {publication.title}
                    </span>
                    <ListingStatusBadge status={publication.status} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {publication.categoryName}
                  </p>
                </div>
              </div>
              {publication.status === "ARCHIVED" ? (
                <span className="text-sm text-muted-foreground">
                  {t("archivedReadOnly")}
                </span>
              ) : (
                <div className="flex items-center gap-2 sm:justify-end">
                  <Link
                    href={`/company/${publication.kind === "offer" ? "offers" : "needs"}/${publication.id}/edit`}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    {t("edit")}
                  </Link>
                  <ArchiveButton
                    kind={publication.kind}
                    id={publication.id}
                    title={publication.title}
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

function PublicationsFallback() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-32" />
        </div>
      </div>
      <div className="flex justify-between gap-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-4 w-52" />
      </div>
      <ListingSkeleton count={4} />
    </div>
  );
}
