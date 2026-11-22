import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getEmbeddingConfig } from "@/server/modules/embeddings/config";
import { buildEmbeddingText } from "@/server/modules/embeddings/text";
import type {
  ListingKind,
  ListingStatus,
} from "@/server/modules/embeddings/types";

export type EnqueueDb = Prisma.TransactionClient;

export type EnqueueListingArgs = {
  kind: ListingKind;
  listingId: string;
  organizationId: string;
  title: string;
  description?: string | null;
  categoryName?: string | null;
  attributes?: unknown;
  status: ListingStatus;
};

export type EnqueueResult =
  | { status: "disabled" }
  | { status: "not-active" }
  | { status: "unchanged"; contentHash: string }
  | { status: "enqueued"; contentHash: string };

type EmbeddingTable = {
  table: Prisma.Sql;
  foreignKey: Prisma.Sql;
};

const EMBEDDING_TABLES: Record<ListingKind, EmbeddingTable> = {
  offer: {
    table: Prisma.raw('"offer_embeddings"'),
    foreignKey: Prisma.raw('"offerId"'),
  },
  need: {
    table: Prisma.raw('"need_embeddings"'),
    foreignKey: Prisma.raw('"needId"'),
  },
};

type ExistingEmbeddingRow = {
  contentHash: string;
  dimensions: number;
  modelRevision: string;
};

/**
 * Cancela jobs pendentes/em execução de uma listagem. Jobs `RUNNING` são
 * marcados `CANCELLED`; o worker valida o hash antes de escrever, pelo que
 * uma escrita em voo nunca sobrepõe conteúdo novo.
 */
export async function cancelEmbeddingJobs(
  db: EnqueueDb,
  args: {
    kind: ListingKind;
    listingId: string;
    model: string;
    exceptContentHash?: string;
  },
): Promise<number> {
  const except = args.exceptContentHash ?? null;

  const result = await db.$executeRaw(Prisma.sql`
    UPDATE "embedding_jobs"
    SET "status" = 'CANCELLED', "updatedAt" = now()
    WHERE "listingKind" = ${args.kind}
      AND "listingId" = ${args.listingId}
      AND "model" = ${args.model}
      AND "status" IN ('PENDING', 'RUNNING')
      AND (${except}::text IS NULL OR "contentHash" <> ${except}::text)
  `);

  return Number(result);
}

export async function getExistingEmbedding(
  db: EnqueueDb,
  args: { kind: ListingKind; listingId: string; model: string },
): Promise<ExistingEmbeddingRow | null> {
  const { table, foreignKey } = EMBEDDING_TABLES[args.kind];
  const rows = await db.$queryRaw<ExistingEmbeddingRow[]>(Prisma.sql`
    SELECT "contentHash", "dimensions", "modelRevision"
    FROM ${table}
    WHERE ${foreignKey} = ${args.listingId}
      AND "model" = ${args.model}
    LIMIT 1
  `);

  return rows[0] ?? null;
}

/**
 * Enfileira (ou reativa) o job de embedding de uma listagem, na mesma
 * transação da escrita de domínio. Nunca chama o provider: a escrita não
 * depende de o modelo estar disponível.
 *
 * Regras:
 * - flag `SEARCH_VECTOR_ENABLED=false` → nenhum job;
 * - listagem não `ACTIVE` → jobs pendentes cancelados;
 * - embedding já existe com o mesmo hash/modelo/revisão → nenhum job;
 * - hash novo → jobs antigos cancelados e job `PENDING` criado/reativado.
 */
export async function enqueueEmbeddingForListing(
  db: EnqueueDb,
  args: EnqueueListingArgs,
): Promise<EnqueueResult> {
  const config = getEmbeddingConfig();

  if (!config.vectorEnabled) {
    return { status: "disabled" };
  }

  if (args.status !== "ACTIVE") {
    await cancelEmbeddingJobs(db, {
      kind: args.kind,
      listingId: args.listingId,
      model: config.model,
    });

    return { status: "not-active" };
  }

  const built = buildEmbeddingText({
    title: args.title,
    description: args.description,
    categoryName: args.categoryName,
    attributes: args.attributes,
    model: config.model,
    modelRevision: config.modelRevision,
  });

  const existing = await getExistingEmbedding(db, {
    kind: args.kind,
    listingId: args.listingId,
    model: config.model,
  });

  if (
    existing &&
    existing.contentHash === built.contentHash &&
    existing.dimensions === config.dimensions &&
    existing.modelRevision === config.modelRevision
  ) {
    await cancelEmbeddingJobs(db, {
      kind: args.kind,
      listingId: args.listingId,
      model: config.model,
      exceptContentHash: built.contentHash,
    });

    return { status: "unchanged", contentHash: built.contentHash };
  }

  await cancelEmbeddingJobs(db, {
    kind: args.kind,
    listingId: args.listingId,
    model: config.model,
    exceptContentHash: built.contentHash,
  });

  await db.$executeRaw(Prisma.sql`
    INSERT INTO "embedding_jobs" (
      "listingKind",
      "listingId",
      "model",
      "contentHash",
      "status",
      "attempts",
      "nextRunAt",
      "createdAt",
      "updatedAt"
    )
    VALUES (
      ${args.kind},
      ${args.listingId},
      ${config.model},
      ${built.contentHash},
      'PENDING',
      0,
      now(),
      now(),
      now()
    )
    ON CONFLICT ("listingKind", "listingId", "model", "contentHash")
    DO UPDATE SET
      "status" = 'PENDING',
      "attempts" = 0,
      "nextRunAt" = now(),
      "lastError" = NULL,
      "updatedAt" = now()
  `);

  return { status: "enqueued", contentHash: built.contentHash };
}

/** Conveniência para scripts: enfileira numa transação curta. */
export async function enqueueListingInTransaction(
  db: PrismaClient,
  args: EnqueueListingArgs,
): Promise<EnqueueResult> {
  return db.$transaction((tx) => enqueueEmbeddingForListing(tx, args));
}
