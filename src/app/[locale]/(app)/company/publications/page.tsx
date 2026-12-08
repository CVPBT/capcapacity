import { cn } from "cn";
import { ArrowRight, FilePlus2, Package, Plus, Search } from "lucide-react";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import ArchiveButton from "@/features/listings/components/archive-button";
import { ListingSkeleton } from "@/features/listings/components/listing-skeleton";
import { ListingStatusBadge } from "@/features/listings/components/listing-status-badge";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";
import { auth } from "@/server/auth";
import { getPrisma } from "@/server/db/client";
import { hasActiveContract } from "@/server/modules/contracts/service";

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
  const session = await auth.api.getSession({ headers: await headers() });
  const organizationId = session?.session.activeOrganizationId ?? null;
  const canCreate = organizationId
    ? await hasActiveContract(getPrisma(), organizationId)
    : false;
  const offerCreateHref = canCreate
    ? "/company/offers/new"
    : `/company/contract?returnTo=${encodeURIComponent("/company/offers/new")}`;
  const needCreateHref = canCreate
    ? "/company/needs/new"
    : `/company/contract?returnTo=${encodeURIComponent("/company/needs/new")}`;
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

  return (
    <>
      <PageHeader title={t("publicationsTitle")} titleAs="h2" />

      <section className="grid gap-4 md:grid-cols-2">
        <PublishCard
          icon={Package}
          tone="availability"
          title={t("publishOfferTitle")}
          description={t("publishOfferBody")}
          cta={t("publishOfferCta")}
          href={offerCreateHref}
        />
        <PublishCard
          icon={Search}
          tone="demand"
          title={t("publishNeedTitle")}
          description={t("publishNeedBody")}
          cta={t("publishNeedCta")}
          href={needCreateHref}
        />
      </section>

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
                href={offerCreateHref}
                className={buttonVariants({ size: "sm" })}
              >
                <Plus aria-hidden="true" className="size-3.5" />
                {t("createOffer")}
              </Link>
              <Link
                href={needCreateHref}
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

function PublishCard({
  icon: Icon,
  tone,
  title,
  description,
  cta,
  href,
}: {
  icon: typeof Package;
  tone: "availability" | "demand";
  title: string;
  description: string;
  cta: string;
  href: string;
}) {
  return (
    <article className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-4">
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={
            tone === "availability"
              ? "grid size-8 shrink-0 place-items-center rounded-md border border-accent/40 bg-accent-subtle text-accent-foreground"
              : "grid size-8 shrink-0 place-items-center rounded-md border border-primary/25 bg-primary/10 text-primary"
          }
        >
          <Icon aria-hidden="true" className="size-4" strokeWidth={1.5} />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm leading-snug font-medium">{title}</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
      <Link
        href={href}
        className={buttonVariants({ size: "sm", className: "shrink-0" })}
      >
        {cta}
        <ArrowRight aria-hidden="true" className="size-3.5" />
      </Link>
    </article>
  );
}

function PublicationsFallback() {
  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-border pb-5">
        <Skeleton className="h-8 w-48" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
      <Skeleton className="h-9 w-64" />
      <ListingSkeleton count={4} />
    </div>
  );
}
