import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { ListingKind } from "./types";

const TABLES: Record<
  ListingKind,
  { table: Prisma.Sql; foreignKey: Prisma.Sql }
> = {
  offer: {
    table: Prisma.raw('"offer_embeddings"'),
    foreignKey: Prisma.raw('"offerId"'),
  },
  need: {
    table: Prisma.raw('"need_embeddings"'),
    foreignKey: Prisma.raw('"needId"'),
  },
};

function parseVector(value: string): number[] | null {
  try {
    const parsed: unknown = JSON.parse(value);

    if (
      !Array.isArray(parsed) ||
      parsed.some((entry) => typeof entry !== "number")
    ) {
      return null;
    }

    return parsed as number[];
  } catch {
    return null;
  }
}

/**
 * Lê vetores já persistidos para um conjunto de listagens, filtrando pelo
 * modelo/dimensões ativos. Listagens sem embedding ficam fora do Map.
 */
export async function loadEmbeddingVectors(args: {
  db: PrismaClient;
  kind: ListingKind;
  ids: readonly string[];
  model: string;
  dimensions: number;
}): Promise<Map<string, number[]>> {
  const map = new Map<string, number[]>();

  if (args.ids.length === 0) {
    return map;
  }

  const { table, foreignKey } = TABLES[args.kind];
  const rows = await args.db.$queryRaw<Array<{ id: string; vector: string }>>(
    Prisma.sql`
      SELECT ${foreignKey} AS "id", "embedding"::text AS "vector"
      FROM ${table}
      WHERE "model" = ${args.model}
        AND "dimensions" = ${args.dimensions}
        AND ${foreignKey} IN (${Prisma.join([...args.ids])})
    `,
  );

  for (const row of rows) {
    const vector = parseVector(row.vector);

    if (vector) {
      map.set(row.id, vector);
    }
  }

  return map;
}
