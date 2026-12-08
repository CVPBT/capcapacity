import { relatedTermsFor } from "./synonyms";
import {
  SEARCH_MAX_OFFSET,
  type SearchKind,
  type SearchListingFilters,
  type SearchSort,
} from "./types";

/**
 * Normalização lexical: Unicode → minúsculas → sem diacríticos → apenas
 * `[a-z0-9]`, com espaços colapsados. É a mesma forma usada pelo wrapper
 * `immutable_unaccent` do PostgreSQL nos índices.
 */
export function normalizeText(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 200);
}

const STOPWORDS = new Set([
  // Português
  "a",
  "o",
  "as",
  "os",
  "um",
  "uma",
  "uns",
  "umas",
  "de",
  "do",
  "da",
  "dos",
  "das",
  "em",
  "no",
  "na",
  "nos",
  "nas",
  "por",
  "pelo",
  "pela",
  "pelos",
  "pelas",
  "para",
  "com",
  "sem",
  "sobre",
  "entre",
  "e",
  "ou",
  "que",
  "se",
  "ja",
  "nao",
  "mais",
  "como",
  "ao",
  "aos",
  "ser",
  "estar",
  "tem",
  "ter",
  "foi",
  "sao",
  "the",
  // Inglês
  "an",
  "of",
  "in",
  "on",
  "for",
  "to",
  "with",
  "and",
  "or",
  "is",
  "are",
  "be",
  "from",
  "at",
  "by",
]);

function isValidToken(token: string): boolean {
  return /^[a-z0-9]{2,40}$/.test(token);
}

export type ParsedSearchQuery = {
  /** Query completa normalizada (usada no trigram). */
  normalized: string;
  /** Tokens efetivos, sem stopwords. */
  tokens: string[];
  /** Todos os termos incluídos no tsquery (originais + sinónimos). */
  expandedTokens: string[];
  /** Expressão `to_tsquery` segura; vazia quando não há termos. */
  tsQuery: string;
  hasFullText: boolean;
};

/**
 * Constrói a query lexical. O input do utilizador nunca é concatenado em SQL:
 * os tokens são validados aqui e o resultado é sempre passado como parâmetro.
 */
export function buildSearchQuery(
  raw: string,
  options?: { categorySlug?: string | null },
): ParsedSearchQuery {
  const normalized = normalizeText(raw);
  const allTokens = normalized.split(" ").filter((token) => token.length > 0);

  const contentTokens = allTokens.filter(
    (token) => !STOPWORDS.has(token) && isValidToken(token),
  );
  const tokens = contentTokens.length > 0 ? contentTokens : allTokens;

  const expanded = new Set<string>();
  const groups: string[][] = [];

  for (const token of tokens) {
    const groupTerms = [
      token,
      ...relatedTermsFor(token, options?.categorySlug),
    ];
    const safeTerms = [...new Set(groupTerms)].filter(isValidToken);

    if (safeTerms.length === 0) {
      continue;
    }

    for (const term of safeTerms) {
      expanded.add(term);
    }

    groups.push(safeTerms);
  }

  const tsQuery = groups.map((group) => `(${group.join(" | ")})`).join(" & ");

  return {
    normalized,
    tokens,
    expandedTokens: [...expanded],
    tsQuery,
    hasFullText: tsQuery.length > 0,
  };
}

function cleanFilterValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, 120) : undefined;
}

/**
 * Normaliza os filtros antes de chegar ao SQL: trim, remoção de vazios e
 * deduplicação de certificações. Valores inválidos são descartados em vez de
 * produzirem um filtro que nunca corresponde.
 */
export function normalizeListingFilters(
  filters: SearchListingFilters,
): SearchListingFilters {
  const normalized: SearchListingFilters = {};
  const region = cleanFilterValue(filters.region)?.toUpperCase();
  const type = cleanFilterValue(filters.type);
  const material = cleanFilterValue(filters.material);
  const availability = cleanFilterValue(filters.availability);

  if (region && /^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(region)) {
    normalized.region = region;
  }

  if (type) normalized.type = type;
  if (material) normalized.material = material;
  if (availability) normalized.availability = availability;

  if (
    typeof filters.minCapacity === "number" &&
    Number.isFinite(filters.minCapacity) &&
    filters.minCapacity >= 0
  ) {
    normalized.minCapacity = filters.minCapacity;
  }

  const certifications = [
    ...new Set(
      (filters.certifications ?? [])
        .map((value) => cleanFilterValue(value))
        .filter((value): value is string => value !== undefined),
    ),
  ].slice(0, 20);

  if (certifications.length > 0) {
    normalized.certifications = certifications;
  }

  if (filters.temperature === true) {
    normalized.temperature = true;
  }

  return normalized;
}

export function hasListingFilters(filters: SearchListingFilters): boolean {
  return Boolean(
    filters.region ||
      filters.type ||
      filters.material ||
      filters.availability ||
      filters.minCapacity !== undefined ||
      (filters.certifications && filters.certifications.length > 0) ||
      filters.temperature,
  );
}

export type SearchOrder = {
  kind: SearchKind;
  sort: SearchSort;
};

export function resolveSort(
  sort: SearchSort | undefined,
  hasQuery: boolean,
): SearchSort {
  if (sort) {
    return sort;
  }

  return hasQuery ? "relevance" : "recent";
}

const CURSOR_PREFIX = "offset:";

export class InvalidSearchCursorError extends Error {
  constructor() {
    super("Cursor de pesquisa inválido.");
    this.name = "InvalidSearchCursorError";
  }
}

/**
 * Cursor opaco sobre o offset. Mantém o contrato estável mesmo que a
 * paginação mude de estratégia mais tarde.
 */
export function encodeSearchCursor(offset: number): string {
  return Buffer.from(`${CURSOR_PREFIX}${offset}`, "utf8").toString("base64url");
}

export function decodeSearchCursor(cursor?: string | null): number {
  if (!cursor) {
    return 0;
  }

  try {
    const decoded = Buffer.from(cursor, "base64url").toString("utf8");

    if (!decoded.startsWith(CURSOR_PREFIX)) {
      throw new InvalidSearchCursorError();
    }

    const offset = Number(decoded.slice(CURSOR_PREFIX.length));

    if (!Number.isInteger(offset) || offset < 0 || offset > SEARCH_MAX_OFFSET) {
      throw new InvalidSearchCursorError();
    }

    return offset;
  } catch (error) {
    if (error instanceof InvalidSearchCursorError) {
      throw error;
    }

    throw new InvalidSearchCursorError();
  }
}
