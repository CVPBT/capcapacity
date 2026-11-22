import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { ParsedSearchQuery } from "./query";
import type { SearchKind, SearchListingItem, SearchSort } from "./types";

type Db = PrismaClient;

const listingSelect = {
  id: true,
  title: true,
  description: true,
  attributes: true,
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

  const byId = new Map(rows.map((row) => [row.id, row]));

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

function orderByFor(sort: SearchSort): Prisma.Sql {
  switch (sort) {
    case "recent":
      return Prisma.sql`o."createdAt" DESC, c.id ASC`;
    case "title":
      return Prisma.sql`public.immutable_unaccent(lower(o."title")) ASC, c.id ASC`;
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
          (0.10 * exp(-extract(epoch from (now() - o."createdAt"))::double precision / 86400.0 / 90.0))
        ) DESC,
        o."createdAt" DESC,
        c.id ASC
      `;
  }
}

export type RepositoryPage = {
  items: SearchListingItem[];
  hasMore: boolean;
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

export async function browseListings(args: {
  db: Db;
  kind: SearchKind;
  categoryId?: string;
  limit: number;
  offset: number;
  sort: SearchSort;
}): Promise<RepositoryPage> {
  const { db, kind, categoryId, limit, offset, sort } = args;
  const where = {
    status: "ACTIVE" as const,
    ...(categoryId ? { categoryId } : {}),
  };
  const orderBy =
    sort === "title"
      ? [{ title: "asc" as const }, { id: "asc" as const }]
      : [{ createdAt: "desc" as const }, { id: "asc" as const }];

  const rows =
    kind === "offer"
      ? await db.offer.findMany({
          where,
          select: listingSelect,
          orderBy,
          take: limit + 1,
          skip: offset,
        })
      : await db.need.findMany({
          where,
          select: listingSelect,
          orderBy,
          take: limit + 1,
          skip: offset,
        });

  const hasMore = rows.length > limit;

  return {
    items: rows.slice(0, limit).map((row) => toItem(kind, row)),
    hasMore,
  };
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
  limit: number;
  offset: number;
  sort: SearchSort;
}): Promise<RepositoryPage> {
  const { db, kind, query, categoryId, limit, offset, sort } = args;
  const table = tableFor(kind);

  const rows = await db.$queryRaw<Array<{ id: string }>>(Prisma.sql`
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
        AND public.immutable_unaccent(lower(o."title")) % p.qn
    )
    SELECT c.id
    FROM candidates c
    JOIN ${table} o ON o."id" = c.id
    CROSS JOIN params p
    GROUP BY c.id, o."title", o."createdAt", p.qn
    ORDER BY ${orderByFor(sort)}
    LIMIT ${limit + 1}
    OFFSET ${offset}
  `);

  const hasMore = rows.length > limit;
  const ids = rows.slice(0, limit).map((row) => row.id);
  const items = await hydrate(db, kind, ids);

  return { items, hasMore };
}
