import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { ParsedSearchQuery } from "./query";
import {
  emptySearchFacets,
  type SearchFacets,
  type SearchKind,
  type SearchListingFilters,
  type SearchListingItem,
  type SearchSort,
} from "./types";

type Db = PrismaClient;

const listingSelect = {
  id: true,
  title: true,
  description: true,
  attributes: true,
  publishedAt: true,
  createdAt: true,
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
        },
      },
    },
  },
  organization: {
    select: {
      name: true,
      slug: true,
      profile: { select: { location: true } },
    },
  },
} as const;

type ListingRow = {
  id: string;
  title: string;
  description: string | null;
  attributes: unknown;
  publishedAt: Date | null;
  createdAt: Date;
  category: SearchListingItem["category"];
  organization: SearchListingItem["organization"];
};

function toItem(kind: SearchKind, row: ListingRow): SearchListingItem {
  return {
    kind,
    id: row.id,
    title: row.title,
    description: row.description,
    attributes: row.attributes,
    publishedAt: row.publishedAt,
    createdAt: row.createdAt,
    category: row.category,
    organization: row.organization,
  };
}

async function hydrate(
  db: Db,
  kind: SearchKind,
  ids: string[],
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
  // rebentar o mercado; são omitidos da projeção pública.
  const byId = new Map(
    rows.filter((row) => row.organization !== null).map((row) => [row.id, row]),
  );

  return ids
    .map((id) => byId.get(id))
    .filter((row): row is NonNullable<typeof row> => row !== undefined)
    .map((row) => toItem(kind, row));
}

function tableFor(kind: SearchKind): Prisma.Sql {
  return kind === "offer" ? Prisma.sql`"offers"` : Prisma.sql`"needs"`;
}

const fullTextDocument = Prisma.sql`(
  setweight(to_tsvector('portuguese', public.immutable_unaccent(coalesce(o."title", ''))), 'A') ||
  setweight(to_tsvector('portuguese', public.immutable_unaccent(coalesce(o."description", ''))), 'B')
)`;

/**
 * Chaves numéricas usadas para capacidade/área. A lista é constante e o
 * fragmento SQL usa literais (nunca input do utilizador) para que o planner
 * possa casar os índices de expressão criados na migração.
 */
const CAPACITY_KEYS = [
  "monthlyCapacity",
  "availableArea",
  "capacity",
  "quantity",
  "quantityAvailable",
  "storageCapacity",
  "dailyCapacity",
] as const;

function numericAttributeSql(key: (typeof CAPACITY_KEYS)[number]): Prisma.Sql {
  const literal = Prisma.raw(`'${key}'`);

  return Prisma.sql`CASE
    WHEN jsonb_typeof(o."attributes"->${literal}) = 'number'
      THEN (o."attributes"->>${literal})::numeric
    WHEN (o."attributes"->>${literal}) ~ '^[0-9]+([.][0-9]+)?$'
      THEN (o."attributes"->>${literal})::numeric
    ELSE NULL
  END`;
}

const capacityValueSql = Prisma.sql`COALESCE(${Prisma.join(
  CAPACITY_KEYS.map(numericAttributeSql),
  ", ",
)})`;

/**
 * Condições dos filtros server-side. Todas as comparações são parametrizadas;
 * só os nomes das chaves e operadores são fragmentos constantes.
 */
function buildFilterConditions(filters: SearchListingFilters): Prisma.Sql[] {
  const conditions: Prisma.Sql[] = [];

  if (filters.location) {
    conditions.push(Prisma.sql`EXISTS (
      SELECT 1
      FROM "company_profiles" p
      WHERE p."organizationId" = o."organizationId"
        AND lower(p."location") = lower(${filters.location})
    )`);
  }

  if (filters.type) {
    conditions.push(Prisma.sql`(
      o."attributes"->>'productionType' = ${filters.type}
      OR o."attributes"->>'storageType' = ${filters.type}
      OR o."attributes"->>'equipmentType' = ${filters.type}
    )`);
  }

  if (filters.material) {
    conditions.push(
      Prisma.sql`(o."attributes"->'materials') @> ${JSON.stringify([
        filters.material,
      ])}::jsonb`,
    );
  }

  if (filters.minCapacity !== undefined) {
    conditions.push(
      Prisma.sql`${capacityValueSql} >= ${filters.minCapacity}::numeric`,
    );
  }

  if (filters.certifications && filters.certifications.length > 0) {
    const certifications = filters.certifications.map(
      (certification) =>
        Prisma.sql`(o."attributes"->'certifications') @> ${JSON.stringify([
          certification,
        ])}::jsonb`,
    );

    conditions.push(Prisma.sql`(${Prisma.join(certifications, " OR ")})`);
  }

  if (filters.temperature) {
    conditions.push(
      Prisma.sql`o."attributes"->>'temperatureControlled' = 'true'`,
    );
  }

  if (filters.availability) {
    conditions.push(
      Prisma.sql`o."attributes"->>'availability' = ${filters.availability}`,
    );
  }

  return conditions;
}

function filterClause(filters: SearchListingFilters): Prisma.Sql {
  const conditions = buildFilterConditions(filters);

  return conditions.length > 0
    ? Prisma.sql`AND ${Prisma.join(conditions, " AND ")}`
    : Prisma.empty;
}

function orderByFor(sort: SearchSort): Prisma.Sql {
  switch (sort) {
    case "capacity":
      // COALESCE escolhe a primeira chave numérica disponível (capacidade ou
      // área); nulls ficam no fim para não parecerem "maiores".
      return Prisma.sql`
        ${capacityValueSql} DESC NULLS LAST,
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
}): Promise<SearchListingItem[]> {
  return hydrate(args.db, args.kind, args.ids);
}

async function countBrowseListings(args: {
  db: Db;
  kind: SearchKind;
  categoryId?: string;
  filters: SearchListingFilters;
}): Promise<number> {
  const { db, kind, categoryId, filters } = args;
  const table = tableFor(kind);
  const rows = await db.$queryRaw<Array<{ total: number }>>(Prisma.sql`
    SELECT count(*)::int AS total
    FROM ${table} o
    CROSS JOIN (SELECT ${categoryId ?? null}::text AS category_id) f
    WHERE o."status" = 'ACTIVE'
      AND (f.category_id IS NULL OR o."categoryId" = f.category_id)
      ${filterClause(filters)}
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
}): Promise<RepositoryPage> {
  const { db, kind, categoryId, limit, offset, sort } = args;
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
        ${filterClause(filters)}
      ORDER BY ${orderByFor(effectiveSort)}
      LIMIT ${limit + 1}
      OFFSET ${offset}
    `),
    countBrowseListings({ db, kind, categoryId, filters }),
  ]);

  const hasMore = rows.length > limit;
  const ids = rows.slice(0, limit).map((row) => row.id);
  const items = await hydrate(db, kind, ids);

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
}): Promise<number> {
  const { db, kind, query, categoryId } = args;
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
      ${filterClause(filters)}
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
}): Promise<RepositoryPage> {
  const { db, kind, query, categoryId, limit, offset, sort } = args;
  const filters = args.filters ?? {};
  const table = tableFor(kind);
  const groupBy =
    sort === "capacity"
      ? Prisma.sql`c.id, o."id", o."title", o."createdAt", o."publishedAt", p.qn, ${capacityValueSql}`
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
          ${filterClause(filters)}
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
          ${filterClause(filters)}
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
    countSearchListings({ db, kind, query, categoryId, filters }),
  ]);

  const hasMore = rows.length > limit;
  const ids = rows.slice(0, limit).map((row) => row.id);
  const items = await hydrate(db, kind, ids);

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
 * Facetas do catálogo `ACTIVE`. Só o filtro de categoria é aplicado (ver a
 * decisão documentada em `types.ts`); `q` e os restantes filtros não reduzem
 * as opções apresentadas.
 */
export async function getFacets(args: {
  db: Db;
  kind: SearchKind;
  categoryId?: string;
}): Promise<SearchFacets> {
  const { db, kind, categoryId } = args;
  const table = tableFor(kind);
  const rows = await db.$queryRaw<FacetRow[]>(Prisma.sql`
    WITH active AS (
      SELECT o."id", o."categoryId", o."attributes", p."location"
      FROM ${table} o
      LEFT JOIN "company_profiles" p
        ON p."organizationId" = o."organizationId"
      CROSS JOIN (SELECT ${categoryId ?? null}::text AS category_id) f
      WHERE o."status" = 'ACTIVE'
        AND (f.category_id IS NULL OR o."categoryId" = f.category_id)
    ),
    facet_values AS (
      SELECT 'category'::text AS facet, a."categoryId" AS value, a."id" AS listing_id
      FROM active a

      UNION ALL

      SELECT 'location', a."location", a."id"
      FROM active a
      WHERE a."location" IS NOT NULL AND a."location" <> ''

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
      CROSS JOIN LATERAL jsonb_array_elements_text(
        CASE
          WHEN jsonb_typeof(a."attributes"->'certifications') = 'array'
            THEN a."attributes"->'certifications'
          ELSE '[]'::jsonb
        END
      ) AS cert(value)
      WHERE cert.value <> ''

      UNION ALL

      SELECT 'availability', a."attributes"->>'availability', a."id"
      FROM active a
      WHERE a."attributes"->>'availability' IS NOT NULL
        AND a."attributes"->>'availability' <> ''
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
      case "location":
        facets.locations.push({ value: row.value, count });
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
      default:
        break;
    }
  }

  facets.categories.sort((a, b) => facetCollator.compare(a.name, b.name));
  sortFacetValues(facets.locations);
  sortFacetValues(facets.types);
  sortFacetValues(facets.materials);
  sortFacetValues(facets.certifications);
  sortFacetValues(facets.availability);

  return facets;
}
