"use client";

import {
  ArrowUpRight,
  MapPin,
  PackageOpen,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ListingSkeleton } from "@/features/listings/components/listing-skeleton";
import {
  asRecord,
  distanceFor,
  formatAttributeValue,
  isEmpty,
  isVerifiedListing,
  monogram,
} from "@/features/listings/format";
import { Link } from "@/i18n/navigation";
import { DEMO_MODE } from "@/lib/demo";
import { trpc } from "@/lib/trpc/react";

type AttributeDefinition = {
  key: string;
  name: string;
  dataType: string;
  unit: string | null;
  isRequired: boolean;
};

type ListingItem = {
  id: string;
  title: string;
  description: string | null;
  attributes: unknown;
  createdAt: string | Date;
  category: {
    name: string;
    slug: string;
    attributeDefinitions: AttributeDefinition[];
  };
  organization: {
    name: string;
    slug: string;
    profile: { location: string | null } | null;
  };
};

type SortOption =
  | "relevance"
  | "match"
  | "recent"
  | "capacity"
  | "distance"
  | "title";

const SORT_OPTIONS: SortOption[] = [
  "relevance",
  "match",
  "recent",
  "capacity",
  "distance",
  "title",
];

function parseSort(value: string | null): SortOption {
  const allowed = DEMO_MODE
    ? SORT_OPTIONS
    : SORT_OPTIONS.filter(
        (option) => option !== "match" && option !== "distance",
      );

  if (value && allowed.includes(value as SortOption)) {
    return value as SortOption;
  }

  return "relevance";
}

function serverSortFor(
  sort: SortOption,
): "relevance" | "recent" | "title" | "capacity" {
  if (sort === "recent" || sort === "title" || sort === "capacity") {
    return sort;
  }

  return "relevance";
}

function parseCertifications(value: string | null): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function sameStrings(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

// Percentagem ilustrativa e estável por publicação (mockup).
function matchPercent(id: string): number {
  let hash = 0;

  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  }

  return 48 + (hash % 51);
}

function matchVariant(score: number) {
  if (score >= 80) return "success" as const;
  if (score >= 62) return "warning" as const;
  return "neutral" as const;
}

export default function PublicListings({ kind }: { kind: "offer" | "need" }) {
  const t = useTranslations("Public");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();

  const [search, setSearch] = useState(searchParams.get("q") ?? "");
  const [debouncedSearch, setDebouncedSearch] = useState(
    searchParams.get("q") ?? "",
  );
  const [categoryId, setCategoryId] = useState(
    searchParams.get("category") ?? "",
  );
  const [sort, setSort] = useState<SortOption>(() =>
    parseSort(searchParams.get("sort")),
  );
  const [location, setLocation] = useState(searchParams.get("location") ?? "");
  const [radius, setRadius] = useState("");
  const [type, setType] = useState(searchParams.get("type") ?? "");
  const [material, setMaterial] = useState(searchParams.get("material") ?? "");
  const [minCapacity, setMinCapacity] = useState(
    searchParams.get("minCapacity") ?? "",
  );
  const [certifications, setCertifications] = useState<string[]>(() =>
    parseCertifications(searchParams.get("certifications")),
  );
  const [temperature, setTemperature] = useState(
    searchParams.get("temperature") === "1",
  );
  const [availability, setAvailability] = useState(
    searchParams.get("availability") ?? "",
  );
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const filtersDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [search]);

  // O URL é a fonte de verdade em back/forward e links partilhados. Só
  // atualizamos o estado quando o URL diverge, para não competir com o input.
  useEffect(() => {
    const params = new URLSearchParams(searchParamsString);
    const nextSearch = params.get("q") ?? "";

    setSearch((current) => (current === nextSearch ? current : nextSearch));
    setDebouncedSearch((current) =>
      current === nextSearch ? current : nextSearch,
    );
    setCategoryId(params.get("category") ?? "");
    setLocation(params.get("location") ?? "");
    setType(params.get("type") ?? "");
    setMaterial(params.get("material") ?? "");
    setMinCapacity(params.get("minCapacity") ?? "");
    setAvailability(params.get("availability") ?? "");
    setTemperature(params.get("temperature") === "1");
    setSort(parseSort(params.get("sort")));
    setCertifications((current) => {
      const next = parseCertifications(params.get("certifications"));
      return sameStrings(current, next) ? current : next;
    });
  }, [searchParamsString]);

  const minCapacityNumber =
    minCapacity.trim() === "" ? undefined : Number(minCapacity);
  const validMinCapacity =
    minCapacityNumber !== undefined &&
    Number.isFinite(minCapacityNumber) &&
    minCapacityNumber >= 0
      ? minCapacityNumber
      : undefined;

  const listingQuery = trpc.search.listings.useInfiniteQuery(
    {
      kind,
      q: debouncedSearch || undefined,
      categoryId: categoryId || undefined,
      limit: 12,
      sort: serverSortFor(sort),
      location: location || undefined,
      type: type || undefined,
      material: material || undefined,
      minCapacity: validMinCapacity,
      certifications: certifications.length > 0 ? certifications : undefined,
      temperature: temperature || undefined,
      availability: availability || undefined,
    },
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      placeholderData: (previousData) => previousData,
    },
  );

  const isLoading = listingQuery.isPending;
  const isError = listingQuery.isError;
  const isSearching =
    listingQuery.isFetching && !listingQuery.isFetchingNextPage && !isLoading;

  const items = useMemo(
    () =>
      (listingQuery.data?.pages.flatMap((page) => page.items) ??
        []) as unknown as ListingItem[],
    [listingQuery.data],
  );

  const facets = listingQuery.data?.pages[0]?.facets;
  const total = listingQuery.data?.pages[0]?.total ?? 0;

  // Mantém os filtros no URL para partilha, recarregamento e back/forward.
  useEffect(() => {
    const params = new URLSearchParams(searchParamsString);

    function setOrDelete(key: string, value: string) {
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
    }

    setOrDelete("q", debouncedSearch);
    setOrDelete("category", categoryId);
    setOrDelete("sort", sort === "relevance" ? "" : sort);
    setOrDelete("location", location);
    setOrDelete("type", type);
    setOrDelete("material", material);
    setOrDelete("minCapacity", minCapacity.trim());
    setOrDelete("certifications", certifications.join(","));
    setOrDelete("temperature", temperature ? "1" : "");
    setOrDelete("availability", availability);

    const next = params.toString();

    if (next !== searchParamsString) {
      router.replace(next ? `${pathname}?${next}` : pathname, {
        scroll: false,
      });
    }
  }, [
    availability,
    categoryId,
    certifications,
    debouncedSearch,
    location,
    material,
    minCapacity,
    pathname,
    router,
    searchParamsString,
    sort,
    temperature,
    type,
  ]);

  useEffect(() => {
    const dialog = filtersDialogRef.current;

    if (!dialog) {
      return;
    }

    if (filtersOpen && !dialog.open) {
      dialog.showModal();
    } else if (!filtersOpen && dialog.open) {
      dialog.close();
    }
  }, [filtersOpen]);

  // Demo-only: raio e verificação continuam no cliente, porque não existem
  // no modelo público. Os restantes filtros e a ordenação são server-side.
  const displayItems = useMemo(() => {
    if (!DEMO_MODE) {
      return items;
    }

    let result = items;

    if (radius) {
      result = result.filter((item) => distanceFor(item.id) <= Number(radius));
    }

    if (verifiedOnly) {
      result = result.filter((item) => isVerifiedListing(item.id));
    }

    if (sort === "distance") {
      result = [...result].sort(
        (a, b) => distanceFor(a.id) - distanceFor(b.id),
      );
    }

    if (sort === "match") {
      result = [...result].sort(
        (a, b) => matchPercent(b.id) - matchPercent(a.id),
      );
    }

    return result;
  }, [items, radius, sort, verifiedOnly]);

  const activeFilters = [
    debouncedSearch,
    categoryId,
    location,
    DEMO_MODE ? radius : "",
    type,
    material,
    minCapacity.trim(),
    availability,
    temperature ? "temperature" : "",
    DEMO_MODE && verifiedOnly ? "verified" : "",
    ...certifications,
  ].filter(Boolean).length;

  const categoryOptions = facets?.categories ?? [];
  const locationOptions = facets?.locations ?? [];
  const typeOptions = facets?.types ?? [];
  const materialOptions = facets?.materials ?? [];
  const certificationOptions = facets?.certifications ?? [];
  const availabilityOptions = facets?.availability ?? [];

  function clearAll() {
    setSearch("");
    setDebouncedSearch("");
    setCategoryId("");
    setLocation("");
    setRadius("");
    setType("");
    setMaterial("");
    setMinCapacity("");
    setCertifications([]);
    setTemperature(false);
    setAvailability("");
    setVerifiedOnly(false);
    setSort("relevance");
    setFiltersOpen(false);
  }

  function closeFilters() {
    setFiltersOpen(false);
  }

  function toggleCertification(value: string) {
    setCertifications((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  }

  function formatValue(
    definition: AttributeDefinition,
    value: unknown,
  ): string {
    return formatAttributeValue({
      dataType: definition.dataType,
      unit: definition.unit,
      value,
      locale,
      yes: t("yes"),
      no: t("no"),
    });
  }

  function attributeChips(item: ListingItem) {
    const attributes = asRecord(item.attributes);

    return item.category.attributeDefinitions
      .filter((definition) => !isEmpty(attributes[definition.key]))
      .slice(0, 3)
      .map((definition) => ({
        key: definition.key,
        label: definition.name,
        value: formatValue(definition, attributes[definition.key]),
      }));
  }

  function renderFilterControls() {
    return (
      <>
        <FilterField label={t("filterCategory")} htmlFor="filter-category">
          <Select
            id="filter-category"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">{t("allCategories")}</option>
            {categoryOptions.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name} ({category.count})
              </option>
            ))}
          </Select>
        </FilterField>

        <FilterField label={t("filterLocation")} htmlFor="filter-location">
          <Select
            id="filter-location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
          >
            <option value="">{t("allLocations")}</option>
            {locationOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.value} ({option.count})
              </option>
            ))}
          </Select>
        </FilterField>

        {DEMO_MODE ? (
          <FilterField label={t("distanceLabel")} htmlFor="filter-radius">
            <Select
              id="filter-radius"
              value={radius}
              onChange={(event) => setRadius(event.target.value)}
            >
              <option value="">{t("distanceAny")}</option>
              <option value="25">{t("distance25")}</option>
              <option value="50">{t("distance50")}</option>
              <option value="100">{t("distance100")}</option>
              <option value="250">{t("distance250")}</option>
            </Select>
          </FilterField>
        ) : null}

        <FilterField label={t("type")} htmlFor="filter-type">
          <Select
            id="filter-type"
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="">{t("typeAny")}</option>
            {typeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.value} ({option.count})
              </option>
            ))}
          </Select>
        </FilterField>

        {materialOptions.length > 0 ? (
          <FilterField label={t("material")} htmlFor="filter-material">
            <Select
              id="filter-material"
              value={material}
              onChange={(event) => setMaterial(event.target.value)}
            >
              <option value="">{t("materialAny")}</option>
              {materialOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.value} ({option.count})
                </option>
              ))}
            </Select>
          </FilterField>
        ) : null}

        <FilterField label={t("minCapacity")} htmlFor="filter-min-capacity">
          <Input
            id="filter-min-capacity"
            type="number"
            inputMode="numeric"
            min={0}
            placeholder={t("minCapacityPlaceholder")}
            value={minCapacity}
            onChange={(event) => setMinCapacity(event.target.value)}
            className="tabular-nums"
          />
        </FilterField>

        {certificationOptions.length > 0 ? (
          <fieldset className="flex flex-col gap-1.5">
            <legend className="label-tech mb-1.5">{t("certifications")}</legend>
            <div className="flex flex-col gap-1.5">
              {certificationOptions.map((option) => (
                <label
                  key={option.value}
                  className="flex min-h-7 items-center justify-between gap-2 text-sm text-foreground"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={certifications.includes(option.value)}
                      onChange={() => toggleCertification(option.value)}
                    />
                    {option.value}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {option.count}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        <label className="flex min-h-8 items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={temperature}
            onChange={(event) => setTemperature(event.target.checked)}
          />
          {t("temperature")}
        </label>

        {availabilityOptions.length > 0 ? (
          <FilterField label={t("availability")} htmlFor="filter-availability">
            <Select
              id="filter-availability"
              value={availability}
              onChange={(event) => setAvailability(event.target.value)}
            >
              <option value="">{t("availabilityAny")}</option>
              {availabilityOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.value} ({option.count})
                </option>
              ))}
            </Select>
          </FilterField>
        ) : null}

        {DEMO_MODE ? (
          <label className="flex min-h-8 items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={verifiedOnly}
              onChange={(event) => setVerifiedOnly(event.target.checked)}
            />
            {t("verifiedOnly")}
          </label>
        ) : null}
      </>
    );
  }

  const basePath = kind === "offer" ? "/offers" : "/needs";
  const actionLabel = kind === "offer" ? t("viewOffer") : t("viewNeed");
  const filtersButtonLabel =
    activeFilters > 0
      ? t("filtersWithCount", { count: activeFilters })
      : t("filters");

  return (
    <>
      <div className="flex flex-col gap-5">
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor="listing-search" className="sr-only">
              {t("search")}
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="listing-search"
                type="search"
                placeholder={t("searchPlaceholder")}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="pl-9"
              />
            </div>
            <p className="mt-1.5 text-[0.6875rem] text-muted-foreground">
              {t("searchScope")}
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            className="shrink-0 lg:hidden"
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
            aria-label={filtersButtonLabel}
            onClick={() => setFiltersOpen(true)}
          >
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            {t("filters")}
            {activeFilters > 0 ? (
              <span
                aria-hidden="true"
                className="grid size-5 place-items-center rounded-full bg-primary text-[0.6875rem] font-semibold text-primary-foreground tabular-nums"
              >
                {activeFilters}
              </span>
            ) : null}
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start">
          <aside className="hidden flex-col gap-4 rounded-lg border border-border bg-surface p-5 shadow-xs lg:sticky lg:top-6 lg:flex">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-h3">
                  <SlidersHorizontal
                    aria-hidden="true"
                    className="size-4 text-muted-foreground"
                  />
                  {t("filters")}
                </h2>
                {activeFilters > 0 ? (
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    {t("activeFilters", { count: activeFilters })}
                  </p>
                ) : null}
              </div>
              {activeFilters > 0 ? (
                <button
                  type="button"
                  onClick={clearAll}
                  className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t("clearAll")}
                </button>
              ) : null}
            </div>

            {renderFilterControls()}
          </aside>

          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p
                className="text-sm text-muted-foreground tabular-nums"
                aria-live="polite"
              >
                {isLoading || isSearching
                  ? t("loading")
                  : t("results", { count: total })}
              </p>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="sortListings"
                  className="text-xs text-muted-foreground"
                >
                  {t("sortBy")}
                </label>
                <Select
                  id="sortListings"
                  containerClassName="w-48"
                  selectSize="sm"
                  value={sort}
                  onChange={(event) =>
                    setSort(event.target.value as SortOption)
                  }
                >
                  {DEMO_MODE ? (
                    <option value="match">{t("sortMatch")}</option>
                  ) : null}
                  <option value="relevance">{t("sortRelevance")}</option>
                  <option value="recent">{t("sortRecent")}</option>
                  <option value="capacity">{t("sortCapacity")}</option>
                  {DEMO_MODE ? (
                    <option value="distance">{t("sortDistance")}</option>
                  ) : null}
                  <option value="title">{t("sortTitle")}</option>
                </Select>
              </div>
            </div>

            {isError ? (
              <Alert
                variant="danger"
                title={t("errorTitle")}
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void listingQuery.refetch()}
                  >
                    {t("retry")}
                  </Button>
                }
              >
                {t("errorBody")}
              </Alert>
            ) : null}

            {isLoading || (isSearching && displayItems.length === 0) ? (
              <ListingSkeleton count={6} />
            ) : null}

            {!isLoading &&
            !isError &&
            !isSearching &&
            displayItems.length === 0 ? (
              <EmptyState
                icon={PackageOpen}
                title={t("emptyTitle")}
                description={
                  activeFilters > 0 ? t("emptyFilteredBody") : t("emptyBody")
                }
                action={
                  activeFilters > 0 ? (
                    <Button variant="outline" size="sm" onClick={clearAll}>
                      {t("clearAll")}
                    </Button>
                  ) : null
                }
              />
            ) : null}

            {displayItems.length > 0 ? (
              <ul className="grid gap-4 md:grid-cols-2">
                {displayItems.map((item) => {
                  const href = `${basePath}/${item.id}`;
                  const org = item.organization;

                  // Defensivo: uma listagem órfã (organização removida fora
                  // do fluxo normal) não deve derrubar o mercado inteiro.
                  if (!org) return null;

                  const chips = attributeChips(item);
                  const score = DEMO_MODE ? matchPercent(item.id) : null;
                  const verified = DEMO_MODE
                    ? isVerifiedListing(item.id)
                    : false;

                  return (
                    <li key={item.id}>
                      <article className="group flex h-full flex-col gap-4 rounded-lg border border-border bg-surface p-5 shadow-xs transition-colors hover:border-border-strong">
                        <div className="flex items-center justify-between gap-3">
                          <Badge variant="outline">{item.category.name}</Badge>
                          {score !== null ? (
                            <Badge variant={matchVariant(score)}>
                              {t("matchScore", { score })}
                            </Badge>
                          ) : null}
                        </div>

                        <div className="flex flex-col gap-2">
                          <h2 className="text-h3">
                            <Link href={href} className="hover:text-primary">
                              {item.title}
                            </Link>
                          </h2>
                          {item.description ? (
                            <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                              {item.description}
                            </p>
                          ) : null}
                        </div>

                        {chips.length > 0 ? (
                          <ul className="flex flex-wrap gap-1.5">
                            {chips.map((chip) => (
                              <li
                                key={chip.key}
                                className="inline-flex items-baseline gap-1 rounded-sm border border-border bg-background px-2 py-1 text-xs"
                              >
                                <span className="text-muted-foreground">
                                  {chip.label}
                                </span>
                                <span className="font-medium text-foreground tabular-nums">
                                  {chip.value}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : null}

                        <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-4">
                          <Link
                            href={`/companies/${org.slug}`}
                            className="flex min-w-0 items-center gap-2.5 hover:text-primary"
                          >
                            <span className="grid size-8 shrink-0 place-items-center rounded-sm bg-primary text-[0.6875rem] font-semibold text-primary-foreground">
                              {monogram(org.name)}
                            </span>
                            <div className="min-w-0">
                              <p className="flex items-center gap-1 truncate text-sm font-medium">
                                {org.name}
                                {verified ? (
                                  <ShieldCheck
                                    aria-label={t("verified")}
                                    className="size-3.5 shrink-0 text-success"
                                  />
                                ) : null}
                              </p>
                              {org.profile?.location ? (
                                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                                  <MapPin
                                    aria-hidden="true"
                                    className="size-3 shrink-0"
                                  />
                                  <span className="truncate">
                                    {org.profile.location}
                                    {DEMO_MODE
                                      ? ` · ${t("distance", { km: distanceFor(item.id) })}`
                                      : null}
                                  </span>
                                </p>
                              ) : null}
                            </div>
                          </Link>

                          <Link
                            href={href}
                            aria-label={`${actionLabel}: ${item.title}`}
                            className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
                          >
                            {actionLabel}
                            <ArrowUpRight
                              aria-hidden="true"
                              className="size-4"
                            />
                          </Link>
                        </div>
                      </article>
                    </li>
                  );
                })}
              </ul>
            ) : null}

            <div className="flex flex-col items-center gap-2 pt-2">
              {listingQuery.hasNextPage ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={listingQuery.isFetchingNextPage}
                  onClick={() => void listingQuery.fetchNextPage()}
                >
                  {listingQuery.isFetchingNextPage
                    ? t("loadingMore")
                    : t("loadMore")}
                </Button>
              ) : null}

              {!isLoading &&
              !isSearching &&
              !listingQuery.hasNextPage &&
              displayItems.length > 0 ? (
                <p className="text-xs text-muted-foreground">
                  {t("endOfResults")}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <dialog
        ref={filtersDialogRef}
        aria-labelledby="listing-filters-title"
        onClose={closeFilters}
        className="fixed inset-x-0 bottom-0 top-auto m-0 h-[85dvh] max-h-[85dvh] w-full max-w-none rounded-t-xl border border-border bg-surface p-0 text-foreground shadow-xl backdrop:bg-foreground/30 lg:hidden"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-border p-4">
            <div>
              <h2 id="listing-filters-title" className="text-h3">
                {t("filters")}
              </h2>
              {activeFilters > 0 ? (
                <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                  {t("activeFilters", { count: activeFilters })}
                </p>
              ) : null}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t("closeFilters")}
              onClick={closeFilters}
            >
              <X aria-hidden="true" />
            </Button>
          </div>

          <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
            {activeFilters > 0 ? (
              <button
                type="button"
                onClick={clearAll}
                className="self-end text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("clearAll")}
              </button>
            ) : null}
            {renderFilterControls()}
          </div>

          <div className="border-t border-border p-4">
            <Button
              type="button"
              className="w-full tabular-nums"
              onClick={closeFilters}
            >
              {t("showResults", { count: total })}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}

function FilterField({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="label-tech">
        {label}
      </label>
      {children}
    </div>
  );
}
