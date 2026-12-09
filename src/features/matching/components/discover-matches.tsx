"use client";

import { cn } from "cn";
import {
  ArrowRight,
  CircleAlert,
  Filter,
  Gauge,
  Radar,
  Star,
  X,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { countryName } from "@/features/company/countries";
import { ListingReputation } from "@/features/listings/components/listing-reputation";
import { Link } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";
import { LOW_COVERAGE_THRESHOLD, percent } from "../format";
import type { MatchItem } from "../types";
import { IntroductionStatusLine } from "./introduction-status";

type MatchFilter =
  | { kind: "all" }
  | { kind: "offers" }
  | { kind: "needs" }
  | { kind: "listing"; listingKind: "offer" | "need"; id: string };

const FILTER_PARAMS = ["listing", "offer", "need", "scope"] as const;
const SKELETON_ROWS = ["first", "second", "third"] as const;

function parseListingValue(value: string | null): MatchFilter | null {
  if (!value) {
    return null;
  }

  const separator = value.indexOf(":");
  if (separator <= 0) {
    return null;
  }

  const kind = value.slice(0, separator);
  const id = value.slice(separator + 1);

  if (!id || (kind !== "offer" && kind !== "need")) {
    return null;
  }

  return { kind: "listing", listingKind: kind, id };
}

function parseMatchFilter(params: {
  get: (name: string) => string | null;
}): MatchFilter {
  const listing = parseListingValue(params.get("listing"));
  if (listing) {
    return listing;
  }

  const offerId = params.get("offer");
  if (offerId) {
    return { kind: "listing", listingKind: "offer", id: offerId };
  }

  const needId = params.get("need");
  if (needId) {
    return { kind: "listing", listingKind: "need", id: needId };
  }

  const scope = params.get("scope");
  if (scope === "offers" || scope === "needs") {
    return { kind: scope };
  }

  return { kind: "all" };
}

function filterSelectValue(filter: MatchFilter): string {
  switch (filter.kind) {
    case "listing":
      return `${filter.listingKind}:${filter.id}`;
    default:
      return filter.kind;
  }
}

function parseSelectValue(value: string): MatchFilter {
  if (value === "offers" || value === "needs") {
    return { kind: value };
  }

  const listing = parseListingValue(value);
  if (listing) {
    return listing;
  }

  return { kind: "all" };
}

function matchesFilter(match: MatchItem, filter: MatchFilter): boolean {
  switch (filter.kind) {
    case "offers":
      return match.ownKind === "offer";
    case "needs":
      return match.ownKind === "need";
    case "listing":
      return filter.listingKind === "offer"
        ? match.offerId === filter.id
        : match.needId === filter.id;
    default:
      return true;
  }
}

function filterParamUpdates(filter: MatchFilter): Record<string, string> {
  switch (filter.kind) {
    case "offers":
      return { scope: "offers" };
    case "needs":
      return { scope: "needs" };
    case "listing":
      return { listing: `${filter.listingKind}:${filter.id}` };
    default:
      return {};
  }
}

function listingTitleInMatches(
  matches: MatchItem[],
  listingKind: "offer" | "need",
  id: string,
): string | null {
  for (const match of matches) {
    if (listingKind === "offer") {
      if (match.ownKind === "offer" && match.own.id === id) {
        return match.own.title;
      }
      if (match.counterpart.kind === "offer" && match.counterpart.id === id) {
        return match.counterpart.title;
      }
    } else {
      if (match.ownKind === "need" && match.own.id === id) {
        return match.own.title;
      }
      if (match.counterpart.kind === "need" && match.counterpart.id === id) {
        return match.counterpart.title;
      }
    }
  }

  return null;
}

export default function DiscoverMatches() {
  const t = useTranslations("Discover");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filterKey = searchParams.toString();
  const [filterPending, startFilterTransition] = useTransition();
  const filter = useMemo(
    () => parseMatchFilter(new URLSearchParams(filterKey)),
    [filterKey],
  );

  const filtersQuery = trpc.match.filters.useQuery();
  const matchesQuery = trpc.match.list.useQuery({ scope: "all" });

  const offers = filtersQuery.data?.offers ?? [];
  const needs = filtersQuery.data?.needs ?? [];
  const hasListings = offers.length > 0 || needs.length > 0;
  const allMatches = (matchesQuery.data ?? []) as MatchItem[];
  const matches = allMatches.filter((match) => matchesFilter(match, filter));
  const selectValue = filterSelectValue(filter);
  const ownListing =
    filter.kind === "listing"
      ? [
          ...offers.map((offer) => ({
            value: `offer:${offer.id}`,
            title: offer.title,
          })),
          ...needs.map((need) => ({
            value: `need:${need.id}`,
            title: need.title,
          })),
        ].find((option) => option.value === selectValue)
      : undefined;
  const listingTitle =
    filter.kind === "listing"
      ? (ownListing?.title ??
        listingTitleInMatches(allMatches, filter.listingKind, filter.id))
      : null;
  const activeFilterLabel = (() => {
    switch (filter.kind) {
      case "offers":
        return t("allOffers");
      case "needs":
        return t("allNeeds");
      case "listing":
        return listingTitle ?? t("selectedListing");
      default:
        return null;
    }
  })();

  const bestScore = matches.length
    ? Math.max(...matches.map((match) => match.compatibilityScore))
    : 0;
  const averageScore = matches.length
    ? matches.reduce((sum, match) => sum + match.compatibilityScore, 0) /
      matches.length
    : 0;

  function updateFilter(nextFilter: MatchFilter) {
    const params = new URLSearchParams(searchParams.toString());

    for (const key of FILTER_PARAMS) {
      params.delete(key);
    }

    for (const [key, value] of Object.entries(filterParamUpdates(nextFilter))) {
      params.set(key, value);
    }

    const query = params.toString();
    startFilterTransition(() => {
      router.push(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {matches.length > 0 ? (
        <div className="grid divide-y divide-border rounded-lg border border-border bg-surface shadow-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Summary
            icon={Radar}
            label={t("summaryTotal")}
            value={String(matches.length)}
          />
          <Summary
            icon={Star}
            label={t("summaryBest")}
            value={percent(bestScore)}
          />
          <Summary
            icon={Gauge}
            label={t("summaryAverage")}
            value={percent(averageScore)}
          />
        </div>
      ) : null}

      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <label htmlFor="matchFilter" className="label-tech">
            {t("filterLabel")}
          </label>
          <div className="flex items-center gap-2">
            <Filter
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <Select
              id="matchFilter"
              containerClassName="w-full sm:w-80"
              value={selectValue}
              onChange={(event) =>
                updateFilter(parseSelectValue(event.target.value))
              }
              disabled={filtersQuery.isLoading || filterPending}
            >
              <option value="all">{t("all")}</option>
              <option value="offers">{t("allOffers")}</option>
              <option value="needs">{t("allNeeds")}</option>

              {filter.kind === "listing" && !ownListing ? (
                <option value={selectValue}>{activeFilterLabel}</option>
              ) : null}

              {offers.length > 0 ? (
                <optgroup label={t("offersGroup")}>
                  {offers.map((offer) => (
                    <option key={offer.id} value={`offer:${offer.id}`}>
                      {offer.title}
                    </option>
                  ))}
                </optgroup>
              ) : null}

              {needs.length > 0 ? (
                <optgroup label={t("needsGroup")}>
                  {needs.map((need) => (
                    <option key={need.id} value={`need:${need.id}`}>
                      {need.title}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </Select>
          </div>
        </div>

        {matchesQuery.data ? (
          <p
            className="text-sm text-muted-foreground"
            aria-live="polite"
            aria-busy={filterPending || undefined}
          >
            {filterPending
              ? t("loading")
              : t("results", { count: matches.length })}
          </p>
        ) : null}
      </div>

      {activeFilterLabel ? (
        <div className="flex flex-wrap items-center gap-2" aria-live="polite">
          <span className="label-tech">{t("activeFilter")}</span>
          <Badge variant="outline">{activeFilterLabel}</Badge>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => updateFilter({ kind: "all" })}
          >
            <X aria-hidden="true" className="size-3.5" />
            {t("clearFilter")}
          </Button>
        </div>
      ) : null}

      {filtersQuery.isLoading ? <ListSkeleton /> : null}

      {filtersQuery.isError ? (
        <Alert
          variant="danger"
          title={t("loadErrorTitle")}
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => void filtersQuery.refetch()}
            >
              {t("retry")}
            </Button>
          }
        >
          {t("loadErrorBody")}
        </Alert>
      ) : null}

      {!filtersQuery.isLoading && !filtersQuery.isError && !hasListings ? (
        <EmptyState
          icon={Radar}
          title={t("noListingsTitle")}
          description={t("noListingsBody")}
          action={
            <div className="flex flex-wrap gap-2">
              <Link
                href="/company/offers/new"
                className="inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-[0.8125rem] font-medium hover:bg-surface-subtle"
              >
                {t("createOffer")}
              </Link>
              <Link
                href="/company/needs/new"
                className="inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-[0.8125rem] font-medium hover:bg-surface-subtle"
              >
                {t("createNeed")}
              </Link>
            </div>
          }
        />
      ) : null}

      {hasListings && matchesQuery.isLoading ? <ListSkeleton /> : null}

      {matchesQuery.isError ? (
        <Alert
          variant="danger"
          title={t("loadErrorTitle")}
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => void matchesQuery.refetch()}
            >
              {t("retry")}
            </Button>
          }
        >
          {t("loadErrorBody")}
        </Alert>
      ) : null}

      {hasListings && matchesQuery.isSuccess && matches.length === 0 ? (
        <EmptyState
          icon={Radar}
          title={t("noMatchesTitle")}
          description={t("noMatchesBody")}
        />
      ) : null}

      {matches.length > 0 ? (
        <ul
          className={cn(
            "flex flex-col gap-3 transition-opacity duration-150",
            filterPending && "opacity-60",
          )}
          aria-busy={filterPending || undefined}
        >
          {matches.map((match, index) => (
            <li key={match.id}>
              <MatchCard match={match} isBest={index === 0} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function MatchCard({ match, isBest }: { match: MatchItem; isBest: boolean }) {
  const t = useTranslations("Discover");
  const tPublic = useTranslations("Public");
  const locale = useLocale();
  const country = match.counterpart.organization.country
    ? countryName(match.counterpart.organization.country, locale)
    : null;
  const score = match.compatibilityScore;
  const coverage = match.coverageScore;
  const showBest = isBest && coverage >= LOW_COVERAGE_THRESHOLD;
  const lowCoverage = coverage < LOW_COVERAGE_THRESHOLD;
  const meta = [
    tPublic("blindCompanyLabel"),
    match.counterpart.category.name,
    country,
  ]
    .filter(Boolean)
    .join(" · ");

  const detailHref = `/matches/${match.offerId}/${match.needId}`;

  return (
    <article
      className={cn(
        "group overflow-hidden rounded-lg border bg-surface shadow-xs transition-colors focus-within:border-border-strong",
        showBest
          ? "border-primary/40 focus-within:border-primary"
          : "border-border",
      )}
    >
      {showBest ? (
        <span aria-hidden="true" className="block h-1 bg-primary" />
      ) : null}

      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                {match.ownKind === "offer" ? t("ownOffer") : t("ownNeed")}
              </span>
              <span className="min-w-0 truncate">{match.own.title}</span>
              <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
              <span>
                {match.counterpart.kind === "offer"
                  ? t("counterpartOffer")
                  : t("counterpartNeed")}
              </span>
              {showBest ? (
                <Badge
                  variant="outline"
                  className="ml-auto border-primary bg-primary text-primary-foreground sm:ml-2"
                >
                  <Star aria-hidden="true" className="size-3" />
                  {t("bestMatch")}
                </Badge>
              ) : null}
            </div>

            <h3 className="text-h3 leading-snug">
              <Link
                href={detailHref}
                className="underline-offset-4 transition-colors hover:text-primary hover:underline"
              >
                {match.counterpart.title}
              </Link>
            </h3>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <p className="text-sm text-muted-foreground">{meta}</p>
              <ListingReputation
                reputation={match.counterpart.organization.reputation}
              />
            </div>

            {match.counterpart.description ? (
              <p className="line-clamp-1 max-w-[80ch] text-sm leading-relaxed text-muted-foreground">
                {match.counterpart.description}
              </p>
            ) : null}
          </div>

          <div className="flex w-full shrink-0 flex-col gap-1.5 sm:w-40 sm:items-end">
            <div className="flex items-baseline gap-1.5">
              <span className="font-heading text-3xl leading-none font-semibold tracking-tight tabular-nums">
                {percent(score)}
              </span>
              <span className="text-xs text-muted-foreground">
                {t("compatibility")}
              </span>
            </div>

            <div
              role="progressbar"
              aria-label={t("compatibility")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(score * 100)}
              aria-valuetext={percent(score)}
              className="h-1 w-full overflow-hidden rounded-sm bg-border sm:w-36"
            >
              <span
                className="block h-full bg-primary"
                style={{ width: percent(score) }}
              />
            </div>

            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
              <span className="text-muted-foreground">{t("coverage")}</span>
              <span className="font-medium text-foreground tabular-nums">
                {percent(coverage)}
              </span>
              {lowCoverage ? (
                <span
                  className="inline-flex items-center gap-1 text-warning"
                  title={t("lowCoverageHint")}
                >
                  <CircleAlert
                    aria-hidden="true"
                    className="size-3.5 shrink-0"
                  />
                  {t("lowCoverage")}
                  <span className="sr-only">. {t("lowCoverageHint")}</span>
                </span>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-border pt-3">
          <div className="min-w-0">
            {match.introduction ? (
              <IntroductionStatusLine introduction={match.introduction} />
            ) : null}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link href={detailHref} className={buttonVariants({ size: "sm" })}>
              {t("viewMatch")}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

function Summary({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Radar;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 p-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-subtle text-muted-foreground">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-heading text-h3 leading-none">{value}</p>
      </div>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      {SKELETON_ROWS.map((row) => (
        <div
          key={row}
          className="overflow-hidden rounded-lg border border-border bg-surface shadow-xs"
        >
          <div className="flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
              <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-full" />
              </div>
              <Skeleton className="h-16 w-full rounded-md sm:w-40" />
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-border pt-3">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-8 w-36 rounded-sm" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
