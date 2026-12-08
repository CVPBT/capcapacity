/**
 * ISO 3166-2 subdivision data used by the company profile and market filters.
 *
 * Only codes that exist in the standard are listed. Countries without a
 * curated list simply do not render a region selector; this keeps the data
 * honest instead of inventing subdivision codes.
 */

export type RegionNames = {
  pt: string;
  en: string;
};

export type RegionDefinition = {
  code: string;
  name: RegionNames;
};

export type RegionOption = {
  code: string;
  name: string;
};

const PT_REGIONS: readonly RegionDefinition[] = [
  { code: "PT-01", name: { pt: "Aveiro", en: "Aveiro" } },
  { code: "PT-02", name: { pt: "Beja", en: "Beja" } },
  { code: "PT-03", name: { pt: "Braga", en: "Braga" } },
  { code: "PT-04", name: { pt: "Bragança", en: "Braganza" } },
  { code: "PT-05", name: { pt: "Castelo Branco", en: "Castelo Branco" } },
  { code: "PT-06", name: { pt: "Coimbra", en: "Coimbra" } },
  { code: "PT-07", name: { pt: "Évora", en: "Evora" } },
  { code: "PT-08", name: { pt: "Faro", en: "Faro" } },
  { code: "PT-09", name: { pt: "Guarda", en: "Guarda" } },
  { code: "PT-10", name: { pt: "Leiria", en: "Leiria" } },
  { code: "PT-11", name: { pt: "Lisboa", en: "Lisbon" } },
  { code: "PT-12", name: { pt: "Portalegre", en: "Portalegre" } },
  { code: "PT-13", name: { pt: "Porto", en: "Porto" } },
  { code: "PT-14", name: { pt: "Santarém", en: "Santarem" } },
  { code: "PT-15", name: { pt: "Setúbal", en: "Setubal" } },
  { code: "PT-16", name: { pt: "Viana do Castelo", en: "Viana do Castelo" } },
  { code: "PT-17", name: { pt: "Vila Real", en: "Vila Real" } },
  { code: "PT-18", name: { pt: "Viseu", en: "Viseu" } },
  {
    code: "PT-20",
    name: { pt: "Região Autónoma dos Açores", en: "Azores" },
  },
  {
    code: "PT-30",
    name: { pt: "Região Autónoma da Madeira", en: "Madeira" },
  },
];

/**
 * Country → subdivisions. Add Spain and other countries here once their
 * official ISO 3166-2 codes are curated and translated.
 */
export const REGIONS_BY_COUNTRY: Readonly<
  Record<string, readonly RegionDefinition[]>
> = {
  PT: PT_REGIONS,
};

const LOCALE_FALLBACK: Record<string, "pt" | "en"> = {
  pt: "pt",
  en: "en",
};

function localeKey(locale: string): "pt" | "en" {
  return LOCALE_FALLBACK[locale] ?? "en";
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

/** True when the country has a curated region list. */
export function hasRegionList(country: string | null | undefined): boolean {
  return Boolean(country && REGIONS_BY_COUNTRY[country.trim().toUpperCase()]);
}

/** Regions for a country, in ISO code order; empty when not curated. */
export function regionDefinitions(
  country: string | null | undefined,
): readonly RegionDefinition[] {
  if (!country) {
    return [];
  }

  return REGIONS_BY_COUNTRY[country.trim().toUpperCase()] ?? [];
}

/** Localized region name, falling back to the raw ISO code. */
export function regionName(
  code: string | null | undefined,
  locale: string,
): string {
  if (!code) {
    return "";
  }

  const normalized = code.trim().toUpperCase();

  for (const regions of Object.values(REGIONS_BY_COUNTRY)) {
    const region = regions.find((entry) => entry.code === normalized);

    if (region) {
      return region.name[localeKey(locale)];
    }
  }

  return normalized;
}

/** True when the region code belongs to the given country's curated list. */
export function regionBelongsToCountry(
  code: string | null | undefined,
  country: string | null | undefined,
): boolean {
  if (!code) {
    return false;
  }

  return regionDefinitions(country).some(
    (region) => region.code === code.trim().toUpperCase(),
  );
}

/** Region options sorted by their localized label. */
export function regionOptions(
  country: string | null | undefined,
  locale = "pt",
): RegionOption[] {
  const regions = regionDefinitions(country);
  const key = localeKey(locale);
  const collator = new Intl.Collator(key === "pt" ? "pt" : "en", {
    sensitivity: "base",
  });

  return regions
    .map((region) => ({ code: region.code, name: region.name[key] }))
    .sort((a, b) => collator.compare(a.name, b.name));
}

/**
 * Best-effort city → region hint for Portuguese cities used by onboarding and
 * seed data. The authoritative backfill lives in the database migration; this
 * map only avoids asking for the region again when the city is unambiguous.
 */
const PT_CITY_REGIONS: Readonly<Record<string, string>> = {
  aveiro: "PT-01",
  beja: "PT-02",
  braga: "PT-03",
  barcelos: "PT-03",
  braganca: "PT-04",
  "castelo branco": "PT-05",
  coimbra: "PT-06",
  evora: "PT-07",
  faro: "PT-08",
  guarda: "PT-09",
  leiria: "PT-10",
  lisboa: "PT-11",
  portalegre: "PT-12",
  porto: "PT-13",
  maia: "PT-13",
  matosinhos: "PT-13",
  "pacos de ferreira": "PT-13",
  "vila nova de gaia": "PT-13",
  santarem: "PT-14",
  setubal: "PT-15",
  "viana do castelo": "PT-16",
  "vila real": "PT-17",
  viseu: "PT-18",
  acores: "PT-20",
  madeira: "PT-30",
  guimaraes: "PT-03",
};

/** Region code for a known Portuguese city, or null when ambiguous. */
export function regionForCity(city: string | null | undefined): string | null {
  if (!city) {
    return null;
  }

  return PT_CITY_REGIONS[normalize(city.split(",")[0] ?? city)] ?? null;
}
