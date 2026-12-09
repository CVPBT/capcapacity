import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import {
  assertDimensions,
  assertValidEmbedding,
  toVectorLiteral,
} from "@/server/modules/embeddings/provider";
import type { ListingKind } from "@/server/modules/embeddings/types";
import { filterClause } from "./sql-filters";
import type { SearchListingFilters } from "./types";

export type VectorScope = "public" | "organization";

export type VectorSearchArgs = {
  db: PrismaClient;
  kind: ListingKind;
  queryEmbedding: readonly number[];
  model: string;
  dimensions: number;
  limit: number;
  categoryId?: string | null;
  organizationId?: string | null;
  /** Public market: hide the viewer's own listings. */
  excludeOrganizationId?: string | null;
  filters?: SearchListingFilters;
  scope?: VectorScope;
};

export type VectorSearchItem = {
  id: string;
  kind: ListingKind;
  title: string;
  description: string | null;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  city: string | null;
  region: string | null;
  attributes: unknown;
  createdAt: Date;
  score: number;
};

export type VectorSearchResult = {
  items: VectorSearchItem[];
  durationMs: number;
  model: string;
  dimensions: number;
  scope: VectorScope;
};

type RawVectorRow = {
  id: string;
  title: string;
  description: string | null;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  city: string | null;
  region: string | null;
  attributes: unknown;
  createdAt: Date;
  score: number | string;
};

const TABLES: Record<
  ListingKind,
  { embeddings: Prisma.Sql; foreignKey: Prisma.Sql; listings: Prisma.Sql }
> = {
  offer: {
    embeddings: Prisma.raw('"offer_embeddings"'),
    foreignKey: Prisma.raw('"offerId"'),
    listings: Prisma.raw('"offers"'),
  },
  need: {
    embeddings: Prisma.raw('"need_embeddings"'),
    foreignKey: Prisma.raw('"needId"'),
    listings: Prisma.raw('"needs"'),
  },
};

function clampLimit(limit: number): number {
  if (!Number.isFinite(limit)) {
    return 20;
  }

  return Math.min(Math.max(Math.trunc(limit), 1), 200);
}

function vectorType(dimensions: number): Prisma.Sql {
  return Prisma.raw(`vector(${assertDimensions(dimensions)})`);
}

/**
 * Pesquisa vetorial exata (sem HNSW), apenas listagens `ACTIVE`.
 *
 * - filtros de categoria, organização e JSONB ficam **dentro** do CTE, para
 *   não desperdiçar candidatos e para que a fusão com o lexical compare
 *   conjuntos que respeitam as mesmas restrições;
 * - projeção pública: nunca devolve `embedding`, contactos, metadata da
 *   organização ou notas internas;
 * - `scope="organization"` obriga a `organizationId` e filtra no SQL;
 *   `scope="public"` é cross-tenant por desenho e não usa o filtro.
 */
export async function vectorSearch(
  args: VectorSearchArgs,
): Promise<VectorSearchResult> {
  const dimensions = assertDimensions(args.dimensions);
  assertValidEmbedding(args.queryEmbedding, dimensions);

  const scope = args.scope ?? (args.organizationId ? "organization" : "public");

  if (scope === "organization" && !args.organizationId) {
    throw new Error(
      "Pesquisa vetorial privada exige organizationId (isolamento por tenant).",
    );
  }

  const organizationId =
    scope === "organization" ? (args.organizationId ?? null) : null;
  const excludeOrganizationId = args.excludeOrganizationId ?? null;
  const categoryId = args.categoryId ?? null;
  const filters = args.filters ?? {};
  const limit = clampLimit(args.limit);
  const literal = toVectorLiteral(args.queryEmbedding);
  const type = vectorType(dimensions);
  const { embeddings, foreignKey, listings } = TABLES[args.kind];
  const startedAt = performance.now();

  const rows = await args.db.$queryRaw<RawVectorRow[]>(Prisma.sql`
    WITH candidates AS (
      SELECT
        listing."id",
        listing."title",
        listing."description",
        listing."categoryId",
        category."name" AS "categoryName",
        category."slug" AS "categorySlug",
        listing."organizationId",
        org."name" AS "organizationName",
        org."slug" AS "organizationSlug",
        profile."city",
        profile."region",
        listing."attributes",
        listing."createdAt",
        1 - (
          embedding."embedding"::${type} <=> ${literal}::${type}
        ) AS "score"
      FROM ${embeddings} AS embedding
      JOIN ${listings} AS listing
        ON listing."id" = embedding.${foreignKey}
      JOIN "categories" AS category
        ON category."id" = listing."categoryId"
      JOIN "organization" AS org
        ON org."id" = listing."organizationId"
      LEFT JOIN "company_profiles" AS profile
        ON profile."organizationId" = listing."organizationId"
      WHERE embedding."model" = ${args.model}
        AND embedding."dimensions" = ${dimensions}
        AND listing."status" = 'ACTIVE'
        AND (${categoryId}::text IS NULL OR listing."categoryId" = ${categoryId}::text)
        AND (${organizationId}::text IS NULL OR listing."organizationId" = ${organizationId}::text)
        AND (${excludeOrganizationId}::text IS NULL OR listing."organizationId" <> ${excludeOrganizationId}::text)
        ${filterClause(filters, "listing")}
    )
    SELECT *
    FROM candidates
    ORDER BY "score" DESC, "id" ASC
    LIMIT ${limit}
  `);

  const items = rows.map((row) => ({
    ...row,
    kind: args.kind,
    score: Number(row.score),
  }));

  return {
    items,
    durationMs: performance.now() - startedAt,
    model: args.model,
    dimensions,
    scope,
  };
}
