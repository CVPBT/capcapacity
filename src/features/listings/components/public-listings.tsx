"use client";

import { cn } from "cn";
import { PackageOpen, Search, SlidersHorizontal, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { regionName } from "@/features/company/regions";
import type { ListingReputationData } from "@/features/listings/components/listing-reputation";
import { ListingSkeleton } from "@/features/listings/components/listing-skeleton";
import { MarketListingRow } from "@/features/listings/components/market-listing-row";
import {
  asRecord,
  distanceFor,
  formatAttributeValue,
  isEmpty,
  isVerifiedListing,
  mergeCapacityAttribute,
} from "@/features/listings/format";
import { DEMO_MODE } from "@/lib/demo";
import { trpc } from "@/lib/trpc/react";

type AttributeDefinition = {
  key: string;
  name: string;
  dataType: string;
  unit: string | null;
  isRequired: boolean;
  sortOrder: number;
};

type MarketOrganization =
  | {
      id: string;
      identified: true;
      name: string;
      slug: string;
      profile: { city: string | null; region: string | null } | null;
      reputation: ListingReputationData;
    }
  | {
      id: string;
      identified: false;
      blindProfile: {
        country: string | null;
        certifications: string[];
      };
      reputation: ListingReputationData;
    };

type ListingItem = {
  id: string;
  kind: "offer" | "need";
  title: string;
  publishedAt: string | Date | null;
  attributes: unknown;
  category: {
    id: string;
    name: string;
    slug: string;
    attributeDefinitions: AttributeDefinition[];
  };
  organization: MarketOrganization;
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

const MAX_CARD_ATTRIBUTES = 3;

// Rótulo do filtro "Tipo" consoante o atributo que a categoria usa.
const TYPE_LABEL_KEYS: Record<
  string,
  "typeProduction" | "typeStorage" | "typeEquipment"
> = {
  productionType: "typeProduction",
  storageType: "typeStorage",
  equipmentType: "typeEquipment",
};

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
  const [region, setRegion] = useState(searchParams.get("region") ?? "");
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
    setRegion(params.get("region") ?? "");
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
      region: region || undefined,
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
    setOrDelete("region", region);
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
    region,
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
    region,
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
  const regionOptions = facets?.regions ?? [];
  const typeOptions = facets?.types ?? [];
  const materialOptions = facets?.materials ?? [];
  const certificationOptions = facets?.certifications ?? [];
  const availabilityOptions = facets?.availability ?? [];
  const filterSupport = facets?.filterSupport;
  const typeKey = filterSupport?.typeKey ?? null;
  const typeLabelKey = typeKey ? TYPE_LABEL_KEYS[typeKey] : undefined;

  // Se a categoria mudar — ou um link antigo trouxer filtros que já não se
  // aplicam — limpamos o estado para não ficar um filtro ativo sem controlo
  // visível a reduzir os resultados.
  useEffect(() => {
    if (!facets || listingQuery.isPlaceholderData) {
      return;
    }

    if (!facets.filterSupport.temperature) {
      setTemperature(false);
    }

    if (!facets.filterSupport.minCapacity) {
      setMinCapacity("");
    }

    if (type && !typeOptions.some((option) => option.value === type)) {
      setType("");
    }

    if (
      material &&
      !materialOptions.some((option) => option.value === material)
    ) {
      setMaterial("");
    }

    if (
      availability &&
      !availabilityOptions.some((option) => option.value === availability)
    ) {
      setAvailability("");
    }

    setCertifications((current) => {
      const next = current.filter((value) =>
        certificationOptions.some((option) => option.value === value),
      );

      return sameStrings(current, next) ? current : next;
    });
  }, [
    availability,
    availabilityOptions,
    certificationOptions,
    facets,
    listingQuery.isPlaceholderData,
    material,
    materialOptions,
    type,
    typeOptions,
  ]);

  function changeCategory(value: string) {
    setCategoryId(value);
    // Os atributos variam por categoria. Limpar os dependentes na troca evita
    // um filtro invisível enquanto chegam as facetas da nova categoria.
    setType("");
    setMaterial("");
    setMinCapacity("");
    setTemperature(false);
    setAvailability("");
  }

  function clearAll() {
    setSearch("");
    setDebouncedSearch("");
    setCategoryId("");
    setRegion("");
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

  // O card é um resumo: mostra só os atributos essenciais (obrigatórios
  // primeiro) e deixa os restantes detalhes para a página da publicação.
  function attributeChips(item: ListingItem) {
    const attributes = asRecord(item.attributes);
    const chips = item.category.attributeDefinitions
      .filter((definition) => !isEmpty(attributes[definition.key]))
      .sort((a, b) => {
        if (a.isRequired !== b.isRequired) {
          return a.isRequired ? -1 : 1;
        }

        if (a.sortOrder !== b.sortOrder) {
          return a.sortOrder - b.sortOrder;
        }

        return a.name.localeCompare(b.name, locale);
      })
      .map((definition) => ({
        key: definition.key,
        label: definition.unit
          ? `${definition.name} (${definition.unit})`
          : definition.name,
        value: formatAttributeValue({
          dataType: definition.dataType,
          unit: definition.unit,
          value: attributes[definition.key],
          locale,
          yes: t("yes"),
          no: t("no"),
        }),
      }));

    return mergeCapacityAttribute(chips).slice(0, MAX_CARD_ATTRIBUTES);
  }

  // As certificações são da empresa, não da publicação. O perfil cego já
  // entrega apenas país e certificações antes de haver contrato.
  function certificationsFor(item: ListingItem) {
    return item.organization.identified
      ? []
      : item.organization.blindProfile.certifications;
  }

  function renderFilterControls() {
    return (
      <>
        <FilterField label={t("filterCategory")} htmlFor="filter-category">
          <Select
            id="filter-category"
            value={categoryId}
            onChange={(event) => changeCategory(event.target.value)}
          >
            <option value="">{t("allCategories")}</option>
            {categoryOptions.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name} ({category.count})
              </option>
            ))}
          </Select>
        </FilterField>

        <FilterField label={t("filterRegion")} htmlFor="filter-region">
          <Select
            id="filter-region"
            value={region}
            onChange={(event) => setRegion(event.target.value)}
          >
            <option value="">{t("allRegions")}</option>
            {regionOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {regionName(option.value, locale)} ({option.count})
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

        {typeOptions.length > 0 ? (
          <FilterField
            label={typeLabelKey ? t(typeLabelKey) : t("type")}
            htmlFor="filter-type"
          >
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
        ) : null}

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

        {filterSupport?.minCapacity ? (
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
        ) : null}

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

        {filterSupport?.temperature ? (
          <label className="flex min-h-8 items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={temperature}
              onChange={(event) => setTemperature(event.target.checked)}
            />
            {t("temperature")}
          </label>
        ) : null}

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
  const actionLabel = t("viewMore");
  const filtersButtonLabel =
    activeFilters > 0
      ? t("filtersWithCount", { count: activeFilters })
      : t("filters");

  function renderSortControl(id: string, className?: string) {
    return (
      <Select
        id={id}
        containerClassName={className ?? "w-44"}
        selectSize="sm"
        value={sort}
        onChange={(event) => setSort(event.target.value as SortOption)}
      >
        {DEMO_MODE ? <option value="match">{t("sortMatch")}</option> : null}
        <option value="relevance">{t("sortRelevance")}</option>
        <option value="recent">{t("sortRecent")}</option>
        <option value="capacity">{t("sortCapacity")}</option>
        {DEMO_MODE ? (
          <option value="distance">{t("sortDistance")}</option>
        ) : null}
        <option value="title">{t("sortTitle")}</option>
      </Select>
    );
  }

  return (
    <>
      <div className="grid gap-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start lg:gap-10">
        <aside className="hidden flex-col gap-5 rounded-xl border border-border border-t-2 border-t-primary bg-surface p-5 shadow-xs lg:sticky lg:top-24 lg:flex">
          <div className="flex items-start justify-between gap-2 pb-1">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold tracking-[0.06em] uppercase">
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

        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-col gap-4 border-b border-border pb-5">
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <label htmlFor="listing-search" className="sr-only">
                  {t("search")}
                </label>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    id="listing-search"
                    type="search"
                    placeholder={t("searchPlaceholder")}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    className="h-11 pl-10"
                  />
                </div>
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

            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p
                className="flex items-center gap-2 text-sm text-muted-foreground tabular-nums"
                aria-live="polite"
                aria-busy={isLoading || isSearching || undefined}
              >
                {isLoading || isSearching
                  ? t("loading")
                  : t("results", { count: total })}
              </p>

              <div className="hidden items-center gap-2 sm:flex">
                <label
                  htmlFor="sortListings"
                  className="text-xs text-muted-foreground"
                >
                  {t("sortBy")}
                </label>
                {renderSortControl("sortListings")}
              </div>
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
            <ListingSkeleton count={5} />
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
            <ul
              className={cn(
                "flex flex-col gap-4 transition-opacity duration-150",
                isSearching && "opacity-60",
              )}
              aria-busy={isSearching || undefined}
            >
              {displayItems.map((item) => {
                const href = `${basePath}/${item.id}`;
                const org = item.organization;

                // Defensivo: uma listagem órfã (organização removida fora
                // do fluxo normal) não deve derrubar o mercado inteiro.
                if (!org) return null;

                return (
                  <MarketListingRow
                    key={item.id}
                    item={item}
                    href={href}
                    actionLabel={actionLabel}
                    chips={attributeChips(item)}
                    certifications={certificationsFor(item)}
                    score={DEMO_MODE ? matchPercent(item.id) : null}
                    verified={DEMO_MODE ? isVerifiedListing(item.id) : false}
                    distance={DEMO_MODE ? distanceFor(item.id) : null}
                  />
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

      <dialog
        ref={filtersDialogRef}
        aria-labelledby="listing-filters-title"
        onClose={closeFilters}
        className="fixed inset-x-0 top-auto bottom-0 m-0 h-[85dvh] max-h-[85dvh] w-full max-w-none rounded-t-xl border border-border bg-surface p-0 text-foreground shadow-xl backdrop:bg-foreground/30 lg:hidden"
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
            <div className="flex flex-col gap-1.5 border-t border-border pt-3">
              <label htmlFor="sortListingsMobile" className="label-tech">
                {t("sortBy")}
              </label>
              {renderSortControl("sortListingsMobile", "w-full")}
            </div>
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
