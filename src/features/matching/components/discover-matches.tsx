"use client";

import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  CircleAlert,
  CircleHelp,
  CircleX,
  FileText,
  Filter,
  Mail,
  MapPin,
  Phone,
  Radar,
  Star,
  UserRound,
  X,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatAttributeValue } from "@/features/listings/format";
import { Link } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

type MatchItem = {
  id: string;
  offerId: string;
  needId: string;
  ownKind: "offer" | "need";
  own: {
    id: string;
    title: string;
    category: { name: string; slug: string };
  };
  counterpart: {
    kind: "offer" | "need";
    id: string;
    title: string;
    description: string | null;
    category: { name: string; slug: string };
    organization: {
      id: string;
      name: string;
      slug: string;
      location?: string | null;
    };
  };
  compatibilityScore: number;
  coverageScore: number;
  contact: ProtectedContact | null;
  explanation: {
    factors: Array<{
      key: string;
      label: string;
      dataType: string;
      unit: string | null;
      value: number | null;
      offerValue: unknown;
      needValue: unknown;
      status: "match" | "partial" | "mismatch" | "unknown";
      required: boolean;
    }>;
  };
};

type MatchFactor = MatchItem["explanation"]["factors"][number];

type ProtectedContact = {
  name: string | null;
  email: string | null;
  phone: string | null;
};

type MatchFilter =
  | { kind: "all" }
  | { kind: "offers" }
  | { kind: "needs" }
  | { kind: "listing"; listingKind: "offer" | "need"; id: string }
  | { kind: "company"; slug: string };

const FILTER_PARAMS = ["listing", "offer", "need", "company", "scope"] as const;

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

  const company = params.get("company");
  if (company) {
    return { kind: "company", slug: company };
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
    case "company":
      return `company:${filter.slug}`;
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

  if (value.startsWith("company:")) {
    const slug = value.slice("company:".length);
    if (slug) {
      return { kind: "company", slug };
    }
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
    case "company":
      return match.counterpart.organization.slug === filter.slug;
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
    case "company":
      return { company: filter.slug };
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

function companyNameInMatches(
  matches: MatchItem[],
  slug: string,
): string | null {
  return (
    matches.find((match) => match.counterpart.organization.slug === slug)
      ?.counterpart.organization.name ?? null
  );
}

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

const LOW_COVERAGE_THRESHOLD = 0.6;

function hasContactDetails(contact: ProtectedContact | null): boolean {
  return Boolean(
    contact?.name?.trim() || contact?.email?.trim() || contact?.phone?.trim(),
  );
}

// Mostra primeiro o que explica um resultado pior: incompatibilidades,
// correspondências parciais e requisitos obrigatórios.
function factorPriority(factor: MatchFactor): number {
  switch (factor.status) {
    case "mismatch":
      return factor.required ? 0 : 1;
    case "partial":
      return factor.required ? 2 : 3;
    case "unknown":
      return factor.required ? 4 : 5;
    default:
      return factor.required ? 6 : 7;
  }
}

function selectKeyFactors(factors: MatchFactor[]): MatchFactor[] {
  return [...factors]
    .sort((first, second) => factorPriority(first) - factorPriority(second))
    .slice(0, 3);
}

export default function DiscoverMatches() {
  const t = useTranslations("Discover");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filterKey = searchParams.toString();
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
  const companyName =
    filter.kind === "company"
      ? companyNameInMatches(allMatches, filter.slug)
      : null;

  const activeFilterLabel = (() => {
    switch (filter.kind) {
      case "offers":
        return t("allOffers");
      case "needs":
        return t("allNeeds");
      case "listing":
        return listingTitle ?? t("selectedListing");
      case "company":
        return t("companyOption", { company: companyName ?? filter.slug });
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
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return (
    <div className="flex flex-col gap-6">
      {matches.length > 0 ? (
        <div className="grid divide-y divide-border rounded-lg border border-border bg-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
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
            icon={Filter}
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
              disabled={filtersQuery.isLoading}
            >
              <option value="all">{t("all")}</option>
              <option value="offers">{t("allOffers")}</option>
              <option value="needs">{t("allNeeds")}</option>

              {filter.kind === "company" ||
              (filter.kind === "listing" && !ownListing) ? (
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
          <p className="text-sm text-muted-foreground">
            {t("results", { count: matches.length })}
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
        <ul className="border-t border-border">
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
  const locale = useLocale();
  const contact = match.contact;
  const hasContact = hasContactDetails(contact);
  const score = match.compatibilityScore;
  const coverage = match.coverageScore;
  const showBest = isBest && coverage >= LOW_COVERAGE_THRESHOLD;
  const keyFactors = selectKeyFactors(match.explanation.factors);
  const keyFactorKeys = new Set(keyFactors.map((factor) => factor.key));
  const remainingFactors = match.explanation.factors.filter(
    (factor) => !keyFactorKeys.has(factor.key),
  );

  const listingHref =
    match.counterpart.kind === "offer"
      ? `/offers/${match.counterpart.id}`
      : `/needs/${match.counterpart.id}`;

  function formatFactor(
    value: unknown,
    factor: MatchItem["explanation"]["factors"][number],
  ) {
    return formatAttributeValue({
      dataType: factor.dataType,
      unit: factor.unit,
      value,
      locale,
      yes: t("yes"),
      no: t("no"),
    });
  }

  return (
    <article className="border-b border-border py-5 last:border-b-0 sm:py-6">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="outline">
            {match.ownKind === "offer" ? t("ownOffer") : t("ownNeed")}
          </Badge>
          <span className="truncate">{match.own.title}</span>
          <ArrowRight aria-hidden="true" className="size-3.5" />
          <Badge variant="neutral">
            {match.counterpart.kind === "offer"
              ? t("counterpartOffer")
              : t("counterpartNeed")}
          </Badge>
          {showBest ? (
            <Badge variant="accent">
              <Star aria-hidden="true" className="size-3" />
              {t("bestMatch")}
            </Badge>
          ) : null}
        </div>

        <div className="flex flex-col gap-1">
          <h3 className="text-h3 leading-snug">
            <Link
              href={listingHref}
              className="underline-offset-4 hover:text-primary hover:underline"
            >
              {match.counterpart.title}
            </Link>
          </h3>
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
            <Building2 aria-hidden="true" className="size-3.5 shrink-0" />
            <Link
              href={`/companies/${match.counterpart.organization.slug}`}
              className="hover:text-primary"
            >
              {match.counterpart.organization.name}
            </Link>
            <span aria-hidden="true">·</span>
            <span>{match.counterpart.category.name}</span>
            {match.counterpart.organization.location ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex min-w-0 items-center gap-1">
                  <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="sr-only">{t("location")}</span>
                  <span className="truncate">
                    {match.counterpart.organization.location}
                  </span>
                </span>
              </>
            ) : null}
          </p>
        </div>

        {match.counterpart.description ? (
          <p className="line-clamp-2 max-w-[70ch] text-sm leading-relaxed text-muted-foreground sm:line-clamp-none">
            {match.counterpart.description}
          </p>
        ) : null}
      </div>

      <div className="mt-4 sm:mt-5">
        <div
          className={
            hasContact
              ? "grid gap-5 lg:grid-cols-[minmax(0,1fr)_15rem] lg:items-start lg:gap-6"
              : "flex flex-col gap-4"
          }
        >
          <div className="flex min-w-0 flex-col gap-4">
            <ScoreSummary compatibility={score} coverage={coverage} />

            {keyFactors.length > 0 ? (
              <section
                aria-label={t("keyFactors")}
                className="flex flex-col gap-2"
              >
                <p className="label-tech">{t("keyFactors")}</p>
                <ul className="flex flex-wrap gap-1.5">
                  {keyFactors.map((factor) => {
                    const value = `${formatFactor(factor.offerValue, factor)} → ${formatFactor(factor.needValue, factor)}`;
                    const chipLabel = t("factorChipLabel", {
                      label: factor.label,
                      value,
                      status: t(`factorStatus.${factor.status}`),
                    });

                    return (
                      <li key={factor.key} className="min-w-0 max-w-full">
                        <Badge
                          variant={statusVariant(factor.status)}
                          className="max-w-full justify-start gap-1.5 py-1 font-normal"
                          aria-label={chipLabel}
                          title={chipLabel}
                        >
                          <FactorStatusIcon status={factor.status} />
                          <span className="max-w-56 shrink-0 truncate font-medium">
                            {factor.label}
                          </span>
                          <span aria-hidden="true" className="opacity-60">
                            ·
                          </span>
                          <span className="min-w-0 truncate opacity-80">
                            {value}
                          </span>
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}

            {remainingFactors.length > 0 ? (
              <details className="group border-t border-border pt-3">
                <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium">
                  <span className="flex items-center gap-1.5">
                    <ChevronDown
                      aria-hidden="true"
                      className="size-4 transition-transform group-open:rotate-180"
                    />
                    {t("otherFactors")}{" "}
                    <span className="text-muted-foreground tabular-nums">
                      ({remainingFactors.length})
                    </span>
                  </span>
                  <span className="hidden text-xs font-normal text-muted-foreground sm:inline">
                    {t("factorLegend")}
                  </span>
                </summary>

                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {remainingFactors.map((factor) => (
                    <li
                      key={factor.key}
                      className="rounded-md border border-border bg-surface p-3 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate font-medium">
                          {factor.label}
                          {factor.required ? (
                            <span aria-hidden="true" className="text-danger">
                              {" "}
                              *
                            </span>
                          ) : null}
                        </span>
                        <Badge variant={statusVariant(factor.status)}>
                          {t(`factorStatus.${factor.status}`)}
                        </Badge>
                      </div>

                      <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                        <div className="min-w-0">
                          <dt className="text-muted-foreground">
                            {t("offered")}
                          </dt>
                          <dd className="truncate text-foreground">
                            {formatFactor(factor.offerValue, factor)}
                          </dd>
                        </div>
                        <div className="min-w-0 text-right">
                          <dt className="text-muted-foreground">
                            {t("required")}
                          </dt>
                          <dd className="truncate text-foreground">
                            {formatFactor(factor.needValue, factor)}
                          </dd>
                        </div>
                      </dl>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>

          {hasContact && contact ? <ContactAside contact={contact} /> : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <Link
          href={listingHref}
          className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-border-strong bg-surface px-3 text-[0.8125rem] font-medium hover:border-primary/40 hover:bg-surface-subtle"
        >
          <FileText aria-hidden="true" className="size-3.5" />
          {t("viewListing")}
        </Link>
        <Link
          href={`/companies/${match.counterpart.organization.slug}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-border-strong bg-surface px-3 text-[0.8125rem] font-medium hover:border-primary/40 hover:bg-surface-subtle"
        >
          <Building2 aria-hidden="true" className="size-3.5" />
          {t("viewCompany")}
        </Link>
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

function ScoreSummary({
  compatibility,
  coverage,
}: {
  compatibility: number;
  coverage: number;
}) {
  const t = useTranslations("Discover");
  const lowCoverage = coverage < LOW_COVERAGE_THRESHOLD;

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3 sm:flex-row sm:items-center sm:gap-4">
      <p className="flex items-baseline gap-1.5 sm:flex-col sm:items-start sm:gap-0">
        <span className="font-heading text-h3 leading-none tabular-nums">
          {percent(compatibility)}
        </span>
        <span className="text-xs text-muted-foreground">
          {t("compatibility")}
        </span>
      </p>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div
          aria-hidden="true"
          className="h-1.5 overflow-hidden rounded-sm bg-surface-subtle"
        >
          <span
            className="block h-full bg-success"
            style={{ width: percent(compatibility) }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="text-muted-foreground">
            {t("coverage")}{" "}
            <span className="font-medium text-foreground tabular-nums">
              {percent(coverage)}
            </span>
          </span>

          {lowCoverage ? (
            <span
              className="inline-flex items-center gap-1 text-warning"
              title={t("lowCoverageHint")}
            >
              <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />
              {t("lowCoverage")}
              <span className="sr-only">. {t("lowCoverageHint")}</span>
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ContactAside({ contact }: { contact: ProtectedContact }) {
  const t = useTranslations("Discover");
  const name = contact.name?.trim();
  const email = contact.email?.trim();
  const phone = contact.phone?.trim();

  return (
    <aside
      aria-label={t("contactTitle")}
      className="flex min-w-0 flex-col gap-2 border-t border-border pt-3 lg:border-t-0 lg:border-l lg:pl-5 lg:pt-0"
    >
      <p className="label-tech">{t("contactTitle")}</p>

      <address className="flex min-w-0 flex-col gap-1.5 text-sm not-italic">
        {name ? (
          <p className="flex min-w-0 items-center gap-2">
            <UserRound
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <span className="truncate">{name}</span>
          </p>
        ) : null}

        {email ? (
          <a
            href={`mailto:${email}`}
            className="flex min-w-0 items-center gap-2 text-primary underline-offset-4 hover:underline"
          >
            <Mail
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <span className="min-w-0 break-all">{email}</span>
          </a>
        ) : null}

        {phone ? (
          <a
            href={`tel:${phone}`}
            className="flex min-w-0 items-center gap-2 hover:text-primary"
          >
            <Phone
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <span className="truncate">{phone}</span>
          </a>
        ) : null}
      </address>
    </aside>
  );
}

function FactorStatusIcon({ status }: { status: MatchFactor["status"] }) {
  switch (status) {
    case "match":
      return <Check aria-hidden="true" className="size-3.5 shrink-0" />;
    case "partial":
      return <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />;
    case "mismatch":
      return <CircleX aria-hidden="true" className="size-3.5 shrink-0" />;
    default:
      return <CircleHelp aria-hidden="true" className="size-3.5 shrink-0" />;
  }
}

function statusVariant(status: MatchFactor["status"]) {
  switch (status) {
    case "match":
      return "success" as const;
    case "partial":
      return "warning" as const;
    case "mismatch":
      return "danger" as const;
    default:
      return "neutral" as const;
  }
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <Skeleton className="h-40 w-full rounded-lg" />
      <Skeleton className="h-40 w-full rounded-lg" />
      <Skeleton className="h-40 w-full rounded-lg" />
    </div>
  );
}
