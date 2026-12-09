import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import {
  type MarketOrganization,
  type MarketOrganizationRow,
  marketOrganizationSelect,
  toMarketOrganization,
} from "@/server/modules/companies/market-profile";
import { getPublicReputations } from "@/server/modules/feedback/service";
import type { ParsedSearchQuery } from "./query";
import {
  CAPACITY_KEYS,
  capacityValueSql,
  excludeOwnOrganizationSql,
  filterClause,
  TYPE_KEYS,
} from "./sql-filters";
import {
  emptySearchFacets,
  type SearchFacets,
  type SearchKind,
  type SearchListingFilters,
  type SearchListingItem,
  type SearchSort,
} from "./types";

type Db = PrismaClient;

/**
 * Projeção pública do mercado: só o resumo do cartão. Descrição, valores dos
 * atributos e disponibilidade nunca entram neste `select`.
 */
const listingSelect = {
  id: true,
  title: true,
  publishedAt: true,
  attributes: true,
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
      attributeDefinitions: {
        select: {
          key: true,
          name: true,
          dataType: true,
          unit: true,
          isRequired: true,
          sortOrder: true,
        },
      },
    },
  },
  organization: marketOrganizationSelect,
} as const;

type ListingRow = {
  id: string;
  title: string;
  publishedAt: Date | null;
  attributes: unknown;
  category: SearchListingItem["category"];
  organization: MarketOrganizationRow;
};

function toItem(
  kind: SearchKind,
  row: ListingRow,
  organization: MarketOrganization,
): SearchListingItem {
  return {
    kind,
    id: row.id,
    title: row.title,
    publishedAt: row.publishedAt,
    attributes: row.attributes,
    category: row.category,
    organization,
  };
}

async function hydrate(
  db: Db,
  kind: SearchKind,
  ids: string[],
  viewerOrganizationId?: string | null,
): Promise<SearchListingItem[]> {
  if (ids.length === 0) {
    return [];
  }

  const rows =
    kind === "offer"
      ? await db.offer.findMany({
          where: { id: { in: ids }, status: "ACTIVE" },
          select: listingSelect,
        })
      : await db.need.findMany({
          where: { id: { in: ids }, status: "ACTIVE" },
          select: listingSelect,
        });

  // Dados órfãos (organização apagada fora do fluxo normal) não devem
  // rebentar o mercado; são omitidos da projeção pública. As publicações da
  // própria empresa também nunca entram no mercado.
  const visible = rows.filter(
    (row) =>
      row.organization !== null &&
      (!viewerOrganizationId || row.organization.id !== viewerOrganizationId),
  );
  const byId = new Map(visible.map((row) => [row.id, row]));
  const reputations = await getPublicReputations(
    db,
    visible.map((row) => row.organization.id),
  );

  return ids
    .map((id) => byId.get(id))
    .filter((row): row is NonNullable<typeof row> => row !== undefined)
    .map((row) =>
      toItem(
        kind,
        row,
        toMarketOrganization(
          row.organization,
          reputations.get(row.organization.id),
        ),
      ),
    );
}

function tableFor(kind: SearchKind): Prisma.Sql {
  return kind === "offer" ? Prisma.sql`"offers"` : Prisma.sql`"needs"`;
}

const fullTextDocument = Prisma.sql`(
  setweight(to_tsvector('portuguese', public.immutable_unaccent(coalesce(o."title", ''))), 'A') ||
  setweight(to_tsvector('portuguese', public.immutable_unaccent(coalesce(o."description", ''))), 'B')
)`;

function orderByFor(sort: SearchSort): Prisma.Sql {
  switch (sort) {
    case "capacity":
      // COALESCE escolhe a primeira chave numérica disponível (capacidade ou
      // área); nulls ficam no fim para não parecerem "maiores".
      return Prisma.sql`
        ${capacityValueSql("o")} DESC NULLS LAST,
        o."publishedAt" DESC NULLS LAST,
        o."id" ASC
      `;
    case "recent":
      return Prisma.sql`o."publishedAt" DESC NULLS LAST, o."id" ASC`;
    case "title":
      return Prisma.sql`public.immutable_unaccent(lower(o."title")) ASC, o."id" ASC`;
    default:
      return Prisma.sql`
        (
          (MAX(c.fts_score)::double precision * 2.0) +
          (MAX(c.trgm_score)::double precision * 0.6) +
          CASE
            WHEN public.immutable_unaccent(lower(o."title")) = p.qn THEN 1.0
            WHEN position(p.qn in public.immutable_unaccent(lower(o."title"))) > 0 THEN 0.35
            ELSE 0.0
          END +
          (0.10 * exp(-extract(epoch from (now() - coalesce(o."publishedAt", o."createdAt")))::double precision / 86400.0 / 90.0))
        ) DESC,
        o."publishedAt" DESC NULLS LAST,
        o."id" ASC
      `;
  }
}

export type RepositoryPage = {
  items: SearchListingItem[];
  hasMore: boolean;
  total: number;
};

/**
 * Hidrata IDs (por exemplo, o resultado fundido de lexical + vector) com a
 * projeção pública canónica. Preserva a ordem recebida e descarta IDs que
 * entretanto deixaram de estar `ACTIVE`.
 */
export function hydrateListingsByIds(args: {
  db: Db;
  kind: SearchKind;
  ids: string[];
  viewerOrganizationId?: string | null;
}): Promise<SearchListingItem[]> {
  return hydrate(args.db, args.kind, args.ids, args.viewerOrganizationId);
}

async function countBrowseListings(args: {
  db: Db;
  kind: SearchKind;
  categoryId?: string;
  filters: SearchListingFilters;
  viewerOrganizationId?: string | null;
}): Promise<number> {
  const { db, kind, categoryId, filters, viewerOrganizationId } = args;
  const table = tableFor(kind);
  const rows = await db.$queryRaw<Array<{ total: number }>>(Prisma.sql`
    SELECT count(*)::int AS total
    FROM ${table} o
    CROSS JOIN (SELECT ${categoryId ?? null}::text AS category_id) f
    WHERE o."status" = 'ACTIVE'
      AND (f.category_id IS NULL OR o."categoryId" = f.category_id)
      ${excludeOwnOrganizationSql(viewerOrganizationId, "o")}
      ${filterClause(filters, "o")}
  `);

  return Number(rows[0]?.total ?? 0);
}

export async function browseListings(args: {
  db: Db;
  kind: SearchKind;
  categoryId?: string;
  filters?: SearchListingFilters;
  limit: number;
  offset: number;
  sort: SearchSort;
  viewerOrganizationId?: string | null;
}): Promise<RepositoryPage> {
  const { db, kind, categoryId, limit, offset, sort, viewerOrganizationId } =
    args;
  const filters = args.filters ?? {};
  const table = tableFor(kind);
  const effectiveSort = sort === "relevance" ? "recent" : sort;

  const [rows, total] = await Promise.all([
    db.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT o."id"
      FROM ${table} o
      CROSS JOIN (SELECT ${categoryId ?? null}::text AS category_id) f
      WHERE o."status" = 'ACTIVE'
        AND (f.category_id IS NULL OR o."categoryId" = f.category_id)
        ${excludeOwnOrganizationSql(viewerOrganizationId, "o")}
        ${filterClause(filters, "o")}
      ORDER BY ${orderByFor(effectiveSort)}
      LIMIT ${limit + 1}
      OFFSET ${offset}
    `),
    countBrowseListings({
      db,
      kind,
      categoryId,
      filters,
      viewerOrganizationId,
    }),
  ]);

  const hasMore = rows.length > limit;
  const ids = rows.slice(0, limit).map((row) => row.id);
  const items = await hydrate(db, kind, ids, viewerOrganizationId);

  return { items, hasMore, total };
}

/**
 * Conta todas as listagens `ACTIVE` que satisfazem a query lexical e os
 * filtros. É usado no caminho lexical puro e, no caminho híbrido, como base
 * para o `total` (os candidatos só-vetoriais podem acrescentar resultados).
 */
export async function countSearchListings(args: {
  db: Db;
  kind: SearchKind;
  query: ParsedSearchQuery;
  categoryId?: string;
  filters?: SearchListingFilters;
  viewerOrganizationId?: string | null;
}): Promise<number> {
  const { db, kind, query, categoryId, viewerOrganizationId } = args;
  const filters = args.filters ?? {};
  const table = tableFor(kind);
  const rows = await db.$queryRaw<Array<{ total: number }>>(Prisma.sql`
    WITH params AS (
      SELECT
        ${query.normalized}::text AS qn,
        to_tsquery('portuguese', ${query.tsQuery}) AS tsq,
        ${categoryId ?? null}::text AS category_id
    )
    SELECT count(*)::int AS total
    FROM ${table} o
    CROSS JOIN params p
    WHERE o."status" = 'ACTIVE'
      AND (p.category_id IS NULL OR o."categoryId" = p.category_id)
      ${excludeOwnOrganizationSql(viewerOrganizationId, "o")}
      ${filterClause(filters, "o")}
      AND (
        ${fullTextDocument} @@ p.tsq
        OR public.immutable_unaccent(lower(o."title")) % p.qn
      )
  `);

  return Number(rows[0]?.total ?? 0);
}

/**
 * Pesquisa FTS + trigram sobre `offers`/`needs`.
 *
 * Devolve apenas IDs ordenados; a hidratação é feita com `select` explícito
 * para nunca trazer contactos/metadata. Toda a input do utilizador é
 * parametrizada; os únicos fragmentos interpolados são constantes internas.
 */
export async function searchListings(args: {
  db: Db;
  kind: SearchKind;
  query: ParsedSearchQuery;
  categoryId?: string;
  filters?: SearchListingFilters;
  limit: number;
  offset: number;
  sort: SearchSort;
  viewerOrganizationId?: string | null;
}): Promise<RepositoryPage> {
  const {
    db,
    kind,
    query,
    categoryId,
    limit,
    offset,
    sort,
    viewerOrganizationId,
  } = args;
  const filters = args.filters ?? {};
  const table = tableFor(kind);
  const groupBy =
    sort === "capacity"
      ? Prisma.sql`c.id, o."id", o."title", o."createdAt", o."publishedAt", p.qn, ${capacityValueSql("o")}`
      : Prisma.sql`c.id, o."id", o."title", o."createdAt", o."publishedAt", p.qn`;

  const [rows, total] = await Promise.all([
    db.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      WITH params AS (
        SELECT
          ${query.normalized}::text AS qn,
          to_tsquery('portuguese', ${query.tsQuery}) AS tsq,
          ${categoryId ?? null}::text AS category_id
      ),
      candidates AS (
        SELECT
          o."id" AS id,
          ts_rank_cd(${fullTextDocument}, p.tsq) AS fts_score,
          0::double precision AS trgm_score
        FROM ${table} o
        CROSS JOIN params p
        WHERE o."status" = 'ACTIVE'
          AND (p.category_id IS NULL OR o."categoryId" = p.category_id)
          ${excludeOwnOrganizationSql(viewerOrganizationId, "o")}
          ${filterClause(filters, "o")}
          AND ${fullTextDocument} @@ p.tsq

        UNION ALL

        SELECT
          o."id" AS id,
          0::double precision AS fts_score,
          similarity(public.immutable_unaccent(lower(o."title")), p.qn) AS trgm_score
        FROM ${table} o
        CROSS JOIN params p
        WHERE o."status" = 'ACTIVE'
          AND (p.category_id IS NULL OR o."categoryId" = p.category_id)
          ${excludeOwnOrganizationSql(viewerOrganizationId, "o")}
          ${filterClause(filters, "o")}
          AND public.immutable_unaccent(lower(o."title")) % p.qn
      )
      SELECT c.id
      FROM candidates c
      JOIN ${table} o ON o."id" = c.id
      CROSS JOIN params p
      GROUP BY ${groupBy}
      ORDER BY ${orderByFor(sort)}
      LIMIT ${limit + 1}
      OFFSET ${offset}
    `),
    countSearchListings({
      db,
      kind,
      query,
      categoryId,
      filters,
      viewerOrganizationId,
    }),
  ]);

  const hasMore = rows.length > limit;
  const ids = rows.slice(0, limit).map((row) => row.id);
  const items = await hydrate(db, kind, ids, viewerOrganizationId);

  return { items, hasMore, total };
}

type FacetRow = {
  facet: string;
  value: string;
  count: number;
  label: string | null;
  slug: string | null;
};

const facetCollator = new Intl.Collator("pt");

function sortFacetValues(
  values: Array<{ value: string; count: number }>,
): Array<{ value: string; count: number }> {
  return values.sort((a, b) => facetCollator.compare(a.value, b.value));
}

/**
 * Facetas do catálogo `ACTIVE`. A lista de categorias é sempre completa, para
 * se poder trocar de categoria; as restantes facetas e o `filterSupport` são
 * limitados pela categoria. `q` e os restantes filtros não reduzem as opções
 * apresentadas. As chaves filtráveis da categoria alimentam `filterSupport`,
 * para a UI esconder filtros que não se aplicam.
 */
export async function getFacets(args: {
  db: Db;
  kind: SearchKind;
  categoryId?: string;
  viewerOrganizationId?: string | null;
}): Promise<SearchFacets> {
  const { db, kind, categoryId, viewerOrganizationId } = args;
  const table = tableFor(kind);
  const rows = await db.$queryRaw<FacetRow[]>(Prisma.sql`
    WITH active AS (
      SELECT
        o."id",
        o."categoryId",
        o."attributes",
        p."region",
        CASE
          WHEN jsonb_typeof(
            (
              CASE
                WHEN cert_org."metadata" IS NULL OR btrim(cert_org."metadata") = ''
                  THEN '{}'::jsonb
                ELSE cert_org."metadata"::jsonb
              END
            )->'certifications'
          ) = 'array'
            THEN (
              CASE
                WHEN cert_org."metadata" IS NULL OR btrim(cert_org."metadata") = ''
                  THEN '{}'::jsonb
                ELSE cert_org."metadata"::jsonb
              END
            )->'certifications'
          ELSE '[]'::jsonb
        END AS "certifications"
      FROM ${table} o
      LEFT JOIN "company_profiles" p
        ON p."organizationId" = o."organizationId"
      LEFT JOIN "organization" cert_org
        ON cert_org."id" = o."organizationId"
      CROSS JOIN (SELECT ${categoryId ?? null}::text AS category_id) f
      WHERE o."status" = 'ACTIVE'
        AND (f.category_id IS NULL OR o."categoryId" = f.category_id)
        ${excludeOwnOrganizationSql(viewerOrganizationId, "o")}
    ),
    catalog AS (
      SELECT o."id", o."categoryId"
      FROM ${table} o
      WHERE o."status" = 'ACTIVE'
        ${excludeOwnOrganizationSql(viewerOrganizationId, "o")}
    ),
    facet_values AS (
      SELECT 'category'::text AS facet, c."categoryId" AS value, c."id" AS listing_id
      FROM catalog c

      UNION ALL

      SELECT 'region', a."region", a."id"
      FROM active a
      WHERE a."region" IS NOT NULL AND a."region" <> ''

      UNION ALL

      SELECT 'type', t.value, a."id"
      FROM active a
      CROSS JOIN LATERAL (
        VALUES
          (a."attributes"->>'productionType'),
          (a."attributes"->>'storageType'),
          (a."attributes"->>'equipmentType')
      ) AS t(value)
      WHERE t.value IS NOT NULL AND t.value <> ''

      UNION ALL

      SELECT 'material', m.value, a."id"
      FROM active a
      CROSS JOIN LATERAL jsonb_array_elements_text(
        CASE
          WHEN jsonb_typeof(a."attributes"->'materials') = 'array'
            THEN a."attributes"->'materials'
          ELSE '[]'::jsonb
        END
      ) AS m(value)
      WHERE m.value <> ''

      UNION ALL

      SELECT 'certification', cert.value, a."id"
      FROM active a
      CROSS JOIN LATERAL jsonb_array_elements_text(a."certifications") AS cert(value)
      WHERE cert.value <> ''

      UNION ALL

      SELECT 'availability', a."attributes"->>'availability', a."id"
      FROM active a
      WHERE a."attributes"->>'availability' IS NOT NULL
        AND a."attributes"->>'availability' <> ''

      UNION ALL

      SELECT 'attribute_key', ad."key", a."id"
      FROM active a
      JOIN "attribute_definitions" ad
        ON ad."categoryId" = a."categoryId"
      WHERE ad."isFilterable" = true
    )
    SELECT
      v.facet,
      v.value,
      count(DISTINCT v.listing_id)::int AS count,
      CASE WHEN v.facet = 'category' THEN c."name" ELSE NULL END AS label,
      CASE WHEN v.facet = 'category' THEN c."slug" ELSE NULL END AS slug
    FROM facet_values v
    LEFT JOIN "categories" c
      ON v.facet = 'category' AND c."id" = v.value
    GROUP BY v.facet, v.value, c."name", c."slug"
    ORDER BY v.facet, lower(v.value)
  `);

  const facets = emptySearchFacets();
  const filterableKeys = new Set<string>();

  for (const row of rows) {
    const count = Number(row.count);

    switch (row.facet) {
      case "category":
        if (row.label && row.slug) {
          facets.categories.push({
            id: row.value,
            name: row.label,
            slug: row.slug,
            count,
          });
        }
        break;
      case "region":
        facets.regions.push({ value: row.value, count });
        break;
      case "type":
        facets.types.push({ value: row.value, count });
        break;
      case "material":
        facets.materials.push({ value: row.value, count });
        break;
      case "certification":
        facets.certifications.push({ value: row.value, count });
        break;
      case "availability":
        facets.availability.push({ value: row.value, count });
        break;
      case "attribute_key":
        filterableKeys.add(row.value);
        break;
      default:
        break;
    }
  }

  const typeKeys = TYPE_KEYS.filter((key) => filterableKeys.has(key));

  facets.filterSupport = {
    typeKey: typeKeys.length === 1 ? typeKeys[0] : null,
    temperature: filterableKeys.has("temperatureControlled"),
    minCapacity: CAPACITY_KEYS.some((key) => filterableKeys.has(key)),
  };

  facets.categories.sort((a, b) => facetCollator.compare(a.name, b.name));
  sortFacetValues(facets.regions);
  sortFacetValues(facets.types);
  sortFacetValues(facets.materials);
  sortFacetValues(facets.certifications);
  sortFacetValues(facets.availability);

  return facets;
}
