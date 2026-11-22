"use client";

import {
  ArrowRight,
  Building2,
  ChevronDown,
  FileText,
  Filter,
  LockKeyhole,
  Mail,
  Phone,
  Radar,
  Star,
  X,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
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
    organization: { id: string; name: string; slug: string };
  };
  compatibilityScore: number;
  coverageScore: number;
  confidenceScore: number;
  contactUnlocked: boolean;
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

type ProtectedContact = {
  name: string | null;
  email: string | null;
  phone: string | null;
};

type ContactQuota = {
  used: number;
  limit: number;
  remaining: number;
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
  const quotaQuery = trpc.match.contactQuota.useQuery();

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
        <div className="grid gap-3 sm:grid-cols-3">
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

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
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
        <ul className="flex flex-col gap-3">
          {matches.map((match, index) => (
            <li key={match.id}>
              <MatchCard
                match={match}
                isBest={index === 0}
                quota={quotaQuery.data}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function MatchCard({
  match,
  isBest,
  quota,
}: {
  match: MatchItem;
  isBest: boolean;
  quota: ContactQuota | undefined;
}) {
  const t = useTranslations("Discover");
  const locale = useLocale();
  const utils = trpc.useUtils();
  const [wantsContact, setWantsContact] = useState(false);
  const contactQuery = trpc.match.contact.useQuery(
    { offerId: match.offerId, needId: match.needId },
    { enabled: wantsContact && match.contactUnlocked },
  );
  const unlock = trpc.match.unlockContact.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.match.list.invalidate(),
        utils.match.contactQuota.invalidate(),
      ]);
    },
  });
  const contact: ProtectedContact | null =
    unlock.data?.contact ?? contactQuery.data?.contact ?? null;
  const currentQuota = unlock.data?.quota ?? quota;
  const contactError = unlock.isError || contactQuery.isError;
  const contactBusy = unlock.isPending || contactQuery.isFetching;

  const score = match.compatibilityScore;
  const scoreVariant =
    score >= 0.75 ? "success" : score >= 0.45 ? "warning" : "neutral";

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
    <article
      className={
        isBest
          ? "flex flex-col gap-4 rounded-lg border border-accent/60 bg-surface p-4 shadow-sm sm:p-5"
          : "flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 shadow-xs sm:p-5"
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-3">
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
          </div>

          <div className="flex flex-col gap-1">
            <Link
              href={listingHref}
              className="font-heading text-h3 leading-snug hover:text-primary"
            >
              {match.counterpart.title}
            </Link>
            <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
              <Building2 aria-hidden="true" className="size-3.5" />
              <Link
                href={`/companies/${match.counterpart.organization.slug}`}
                className="hover:text-primary"
              >
                {match.counterpart.organization.name}
              </Link>
              <span aria-hidden="true">·</span>
              <span>{match.counterpart.category.name}</span>
            </p>
          </div>

          {match.counterpart.description ? (
            <p className="max-w-[70ch] text-sm text-muted-foreground">
              {match.counterpart.description}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col items-end gap-1.5">
          {isBest ? (
            <Badge variant="accent">
              <Star aria-hidden="true" className="size-3" />
              {t("bestMatch")}
            </Badge>
          ) : null}
          <Badge variant={scoreVariant} className="text-sm">
            {percent(score)}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {t("compatibility")}
          </span>
        </div>
      </div>

      <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-3">
        <Measure label={t("compatibility")} value={match.compatibilityScore} />
        <Measure label={t("coverage")} value={match.coverageScore} />
        <Measure label={t("confidence")} value={match.confidenceScore} />
      </div>

      <div
        className="flex flex-col gap-3 border-t border-border pt-4"
        aria-live="polite"
      >
        {contact ? (
          <>
            <div className="flex items-center gap-2">
              <p className="label-tech">{t("contactUnlocked")}</p>
            </div>
            <div className="flex flex-col gap-1.5 text-sm">
              {contact.name ? <p>{contact.name}</p> : null}
              {contact.email ? (
                <a
                  href={`mailto:${contact.email}`}
                  className="flex items-center gap-2 text-primary underline-offset-4 hover:underline"
                >
                  <Mail aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">{contact.email}</span>
                </a>
              ) : null}
              {contact.phone ? (
                <p className="flex items-center gap-2">
                  <Phone
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                  {contact.phone}
                </p>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <LockKeyhole
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
              <p className="text-sm font-medium">{t("contactTitle")}</p>
            </div>
            <p className="max-w-[70ch] text-sm text-muted-foreground">
              {t("contactLockedBody")}
            </p>

            {match.contactUnlocked ? (
              <Button
                type="button"
                size="sm"
                className="w-full sm:w-fit"
                disabled={contactBusy}
                onClick={() => {
                  setWantsContact(true);
                  if (contactQuery.isError) {
                    void contactQuery.refetch();
                  }
                }}
              >
                {contactBusy ? t("loadingContact") : t("viewContact")}
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  size="sm"
                  className="w-full sm:w-fit"
                  disabled={contactBusy || currentQuota?.remaining === 0}
                  onClick={() =>
                    unlock.mutate({
                      offerId: match.offerId,
                      needId: match.needId,
                    })
                  }
                >
                  <LockKeyhole aria-hidden="true" className="size-4" />
                  {unlock.isPending
                    ? t("unlockingContact")
                    : t("unlockContact")}
                </Button>
                {currentQuota ? (
                  <p className="text-xs text-muted-foreground">
                    {currentQuota.remaining > 0
                      ? t("quotaRemaining", {
                          remaining: currentQuota.remaining,
                          limit: currentQuota.limit,
                        })
                      : t("quotaExhausted")}
                  </p>
                ) : null}
              </>
            )}

            {contactError ? (
              <p role="alert" className="text-xs text-danger">
                {t("unlockError")}
              </p>
            ) : null}
          </>
        )}
      </div>

      {match.explanation.factors.length > 0 ? (
        <details className="group border-t border-border pt-4">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/35 [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2">
              <ChevronDown
                aria-hidden="true"
                className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
              />
              <span className="text-sm font-medium">{t("factors")}</span>
              <Badge variant="neutral">
                {match.explanation.factors.length}
              </Badge>
            </span>
            <span className="text-xs text-muted-foreground">
              {t("factorLegend")}
            </span>
          </summary>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {match.explanation.factors.map((factor) => (
              <li
                key={factor.key}
                className="flex flex-col gap-2 rounded-md border border-border bg-background p-3 text-sm"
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

                <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="label-tech block text-[0.625rem]">
                      {t("offered")}
                    </span>
                    <span className="block truncate text-foreground">
                      {formatFactor(factor.offerValue, factor)}
                    </span>
                  </div>
                  <ArrowRight
                    aria-hidden="true"
                    className="mb-0.5 size-3 text-muted-foreground"
                  />
                  <div className="min-w-0 text-right">
                    <span className="label-tech block text-[0.625rem]">
                      {t("required")}
                    </span>
                    <span className="block truncate text-foreground">
                      {formatFactor(factor.needValue, factor)}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <Link
          href={listingHref}
          className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-border-strong bg-surface px-3 text-[0.8125rem] font-medium hover:border-primary/35 hover:bg-surface-subtle"
        >
          <FileText aria-hidden="true" className="size-3.5" />
          {t("viewListing")}
        </Link>
        <Link
          href={`/companies/${match.counterpart.organization.slug}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-border-strong bg-surface px-3 text-[0.8125rem] font-medium hover:border-primary/35 hover:bg-surface-subtle"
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
    <div className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4 shadow-xs">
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

function Measure({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{label}</span>
        <span className="font-medium text-foreground">{percent(value)}</span>
      </div>
      <div
        aria-hidden="true"
        className="h-1.5 overflow-hidden rounded-sm bg-surface-subtle"
      >
        <span
          className="block h-full bg-success"
          style={{ width: percent(value) }}
        />
      </div>
    </div>
  );
}

function statusVariant(
  status: MatchItem["explanation"]["factors"][number]["status"],
) {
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
