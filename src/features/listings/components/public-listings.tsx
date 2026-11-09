"use client";

import {
  ArrowUpRight,
  MapPin,
  PackageOpen,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useMemo, useState } from "react";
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

type SortOption = "match" | "recent" | "capacity" | "distance" | "title";

function capacityValue(
  item: ListingItem,
  definitions: AttributeDefinition[],
): number {
  const attributes = asRecord(item.attributes);
  const definition = definitions.find((entry) =>
    /capacity|capacidade|area|available|quantity|quantidade/i.test(entry.key),
  );

  if (!definition) {
    return 0;
  }

  const value = attributes[definition.key];
  return typeof value === "number" ? value : 0;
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

function toArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

export default function PublicListings({ kind }: { kind: "offer" | "need" }) {
  const t = useTranslations("Public");
  const locale = useLocale();

  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [location, setLocation] = useState("");
  const [radius, setRadius] = useState("");
  const [type, setType] = useState("");
  const [material, setMaterial] = useState("");
  const [minCapacity, setMinCapacity] = useState("");
  const [certifications, setCertifications] = useState<string[]>([]);
  const [temperature, setTemperature] = useState(false);
  const [availability, setAvailability] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sort, setSort] = useState<SortOption>(DEMO_MODE ? "match" : "recent");

  const { data: categories } = trpc.category.list.useQuery();

  const offerQuery = trpc.offer.listPublic.useQuery(
    { categoryId: categoryId || undefined, limit: 48 },
    { enabled: kind === "offer" },
  );
  const needQuery = trpc.need.listPublic.useQuery(
    { categoryId: categoryId || undefined, limit: 48 },
    { enabled: kind === "need" },
  );

  const activeQuery = kind === "offer" ? offerQuery : needQuery;
  const isLoading = activeQuery.isLoading;
  const isError = activeQuery.isError;
  const basePath = kind === "offer" ? "/offers" : "/needs";
  const actionLabel = kind === "offer" ? t("viewOffer") : t("viewNeed");

  const items = (activeQuery.data?.items ?? []) as unknown as ListingItem[];

  const locations = useMemo(() => {
    const values = new Set<string>();

    for (const item of items) {
      const value = item.organization.profile?.location;

      if (value) {
        values.add(value);
      }
    }

    return [...values].sort((a, b) => a.localeCompare(b, locale));
  }, [items, locale]);

  const typeOptions = useMemo(() => {
    const values = new Set<string>();

    for (const item of items) {
      const attributes = asRecord(item.attributes);
      const value =
        attributes.productionType ??
        attributes.storageType ??
        attributes.equipmentType;

      if (typeof value === "string") {
        values.add(value);
      }
    }

    return [...values].sort((a, b) => a.localeCompare(b, locale));
  }, [items, locale]);

  const materialOptions = useMemo(() => {
    const values = new Set<string>();

    for (const item of items) {
      for (const value of toArray(asRecord(item.attributes).materials)) {
        values.add(value);
      }
    }

    return [...values].sort((a, b) => a.localeCompare(b, locale));
  }, [items, locale]);

  const certificationOptions = useMemo(() => {
    const values = new Set<string>();

    for (const item of items) {
      for (const value of toArray(asRecord(item.attributes).certifications)) {
        values.add(value);
      }
    }

    return [...values].sort((a, b) => a.localeCompare(b, locale));
  }, [items, locale]);

  const availabilityOptions = useMemo(() => {
    const values = new Set<string>();

    for (const item of items) {
      const value = asRecord(item.attributes).availability;

      if (typeof value === "string") {
        values.add(value);
      }
    }

    return [...values].sort((a, b) => a.localeCompare(b, locale));
  }, [items, locale]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();

    return items.filter((item) => {
      const attributes = asRecord(item.attributes);
      const typeValue =
        attributes.productionType ??
        attributes.storageType ??
        attributes.equipmentType;

      if (query) {
        const haystack =
          `${item.title} ${item.description ?? ""} ${item.category.name} ${item.organization.name}`.toLowerCase();

        if (!haystack.includes(query)) return false;
      }

      if (location && item.organization.profile?.location !== location) {
        return false;
      }

      if (DEMO_MODE && radius && distanceFor(item.id) > Number(radius)) {
        return false;
      }

      if (type && typeValue !== type) {
        return false;
      }

      if (material && !toArray(attributes.materials).includes(material)) {
        return false;
      }

      if (
        minCapacity &&
        capacityValue(item, item.category.attributeDefinitions) <
          Number(minCapacity)
      ) {
        return false;
      }

      if (
        certifications.length > 0 &&
        !certifications.some((certification) =>
          toArray(attributes.certifications).includes(certification),
        )
      ) {
        return false;
      }

      if (temperature && attributes.temperatureControlled !== true) {
        return false;
      }

      if (availability && attributes.availability !== availability) {
        return false;
      }

      if (DEMO_MODE && verifiedOnly && !isVerifiedListing(item.id)) {
        return false;
      }

      return true;
    });
  }, [
    items,
    search,
    location,
    radius,
    type,
    material,
    minCapacity,
    certifications,
    temperature,
    availability,
    verifiedOnly,
  ]);

  const visibleItems = useMemo(() => {
    const sorted = [...filteredItems];

    switch (sort) {
      case "capacity":
        sorted.sort(
          (a, b) =>
            capacityValue(b, b.category.attributeDefinitions) -
            capacityValue(a, a.category.attributeDefinitions),
        );
        break;
      case "distance":
        if (DEMO_MODE) {
          sorted.sort((a, b) => distanceFor(a.id) - distanceFor(b.id));
        } else {
          sorted.sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
          );
        }
        break;
      case "title":
        sorted.sort((a, b) => a.title.localeCompare(b.title, locale));
        break;
      case "recent":
        sorted.sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
        break;
      default:
        if (DEMO_MODE) {
          sorted.sort((a, b) => matchPercent(b.id) - matchPercent(a.id));
        } else {
          sorted.sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
          );
        }
    }

    return sorted;
  }, [filteredItems, sort, locale]);

  const activeFilters = [
    search,
    categoryId,
    location,
    DEMO_MODE ? radius : "",
    type,
    material,
    minCapacity,
    availability,
    temperature ? "temperature" : "",
    DEMO_MODE && verifiedOnly ? "verified" : "",
    ...certifications,
  ].filter(Boolean).length;

  function clearAll() {
    setSearch("");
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

  return (
    <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start">
      <aside className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-5 shadow-xs lg:sticky lg:top-6">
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
              <p className="mt-1 text-xs text-muted-foreground">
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

        <FilterField label={t("search")}>
          <Input
            type="search"
            aria-label={t("search")}
            placeholder={t("searchPlaceholder")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </FilterField>

        <FilterField label={t("filterCategory")}>
          <Select
            aria-label={t("filterCategory")}
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">{t("allCategories")}</option>
            {categories?.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </FilterField>

        <FilterField label={t("filterLocation")}>
          <Select
            aria-label={t("filterLocation")}
            value={location}
            onChange={(event) => setLocation(event.target.value)}
          >
            <option value="">{t("allLocations")}</option>
            {locations.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </FilterField>

        {DEMO_MODE ? (
          <FilterField label={t("distanceLabel")}>
            <Select
              aria-label={t("distanceLabel")}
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

        <FilterField label={t("type")}>
          <Select
            aria-label={t("type")}
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="">{t("typeAny")}</option>
            {typeOptions.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </FilterField>

        {materialOptions.length > 0 ? (
          <FilterField label={t("material")}>
            <Select
              aria-label={t("material")}
              value={material}
              onChange={(event) => setMaterial(event.target.value)}
            >
              <option value="">{t("materialAny")}</option>
              {materialOptions.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Select>
          </FilterField>
        ) : null}

        <FilterField label={t("minCapacity")}>
          <Input
            type="number"
            min={0}
            aria-label={t("minCapacity")}
            placeholder={t("minCapacityPlaceholder")}
            value={minCapacity}
            onChange={(event) => setMinCapacity(event.target.value)}
          />
        </FilterField>

        {certificationOptions.length > 0 ? (
          <div className="flex flex-col gap-2">
            <span className="label-tech">{t("certifications")}</span>
            <div className="flex flex-col gap-1.5">
              {certificationOptions.map((certification) => (
                <label
                  key={certification}
                  className="flex items-center gap-2 text-sm text-foreground"
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={certifications.includes(certification)}
                    onChange={() => toggleCertification(certification)}
                  />
                  {certification}
                </label>
              ))}
            </div>
          </div>
        ) : null}

        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={temperature}
            onChange={(event) => setTemperature(event.target.checked)}
          />
          {t("temperature")}
        </label>

        {availabilityOptions.length > 0 ? (
          <FilterField label={t("availability")}>
            <Select
              aria-label={t("availability")}
              value={availability}
              onChange={(event) => setAvailability(event.target.value)}
            >
              <option value="">{t("availabilityAny")}</option>
              {availabilityOptions.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Select>
          </FilterField>
        ) : null}

        {DEMO_MODE ? (
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={verifiedOnly}
              onChange={(event) => setVerifiedOnly(event.target.checked)}
            />
            {t("verifiedOnly")}
          </label>
        ) : null}
      </aside>

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {isLoading
              ? t("loading")
              : t("results", { count: visibleItems.length })}
          </p>

          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{t("sortBy")}</span>
            <Select
              id="sortListings"
              aria-label={t("sortBy")}
              containerClassName="w-48"
              selectSize="sm"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortOption)}
            >
              {DEMO_MODE ? (
                <option value="match">{t("sortMatch")}</option>
              ) : null}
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
                onClick={() => void activeQuery.refetch()}
              >
                {t("retry")}
              </Button>
            }
          >
            {t("errorBody")}
          </Alert>
        ) : null}

        {isLoading ? <ListingSkeleton count={6} /> : null}

        {!isLoading && !isError && visibleItems.length === 0 ? (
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

        {visibleItems.length > 0 ? (
          <ul className="grid gap-4 md:grid-cols-2">
            {visibleItems.map((item) => {
              const href = `${basePath}/${item.id}`;
              const org = item.organization;
              const chips = attributeChips(item);
              const score = DEMO_MODE ? matchPercent(item.id) : null;
              const verified = DEMO_MODE ? isVerifiedListing(item.id) : false;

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
                            <span className="font-medium text-foreground">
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
                        <ArrowUpRight aria-hidden="true" className="size-4" />
                      </Link>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

function FilterField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="label-tech">{label}</span>
      {children}
    </div>
  );
}
