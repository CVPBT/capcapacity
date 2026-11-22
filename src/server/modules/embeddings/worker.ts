import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import {
  assertDimensions,
  assertValidEmbedding,
  type EmbeddingProvider,
  type EmbeddingVector,
  toVectorLiteral,
} from "@/server/modules/embeddings/provider";
import {
  type EnqueueDb,
  getExistingEmbedding,
} from "@/server/modules/embeddings/service";
import {
  buildEmbeddingText,
  redactPII,
} from "@/server/modules/embeddings/text";
import type { ListingKind } from "@/server/modules/embeddings/types";

const BACKOFF_SECONDS = [30, 120, 600, 3_600, 21_600] as const;
const DEFAULT_BATCH_SIZE = 16;
const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_LEASE_MINUTES = 15;
const MAX_ERROR_CHARS = 1_000;

type ClaimedJob = {
  id: bigint | string;
  listingKind: ListingKind;
  listingId: string;
  model: string;
  contentHash: string;
  attempts: number;
};

type ListingRow = {
  id: string;
  organizationId: string;
  title: string;
  description: string | null;
  attributes: unknown;
  status: string;
  category: { name: string };
};

export type WorkerReport = {
  leased: number;
  claimed: number;
  done: number;
  skipped: number;
  cancelled: number;
  retried: number;
  failed: number;
};

export type RunWorkerOnceOptions = {
  db: PrismaClient;
  provider: EmbeddingProvider;
  batchSize?: number;
  maxAttempts?: number;
  leaseMinutes?: number;
  timeoutMs?: number;
};

const EMBEDDING_TABLES: Record<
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

function clampBatchSize(value: number | undefined): number {
  if (!value || !Number.isFinite(value)) {
    return DEFAULT_BATCH_SIZE;
  }

  return Math.min(Math.max(Math.trunc(value), 1), 100);
}

function errorMessage(error: unknown): string {
  const raw =
    error instanceof Error ? `${error.name}: ${error.message}` : String(error);

  return redactPII(raw).slice(0, MAX_ERROR_CHARS);
}

async function loadListing(
  db: PrismaClient,
  kind: ListingKind,
  listingId: string,
): Promise<ListingRow | null> {
  if (kind === "offer") {
    return db.offer.findUnique({
      where: { id: listingId },
      select: {
        id: true,
        organizationId: true,
        title: true,
        description: true,
        attributes: true,
        status: true,
        category: { select: { name: true } },
      },
    });
  }

  return db.need.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      organizationId: true,
      title: true,
      description: true,
      attributes: true,
      status: true,
      category: { select: { name: true } },
    },
  });
}

async function markDone(
  db: PrismaClient,
  jobId: bigint | string,
): Promise<void> {
  await db.$executeRaw(Prisma.sql`
    UPDATE "embedding_jobs"
    SET "status" = 'DONE', "lastError" = NULL, "updatedAt" = now()
    WHERE "id" = ${String(jobId)}::bigint
  `);
}

async function markCancelled(
  db: PrismaClient,
  jobId: bigint | string,
  reason: string,
): Promise<void> {
  await db.$executeRaw(Prisma.sql`
    UPDATE "embedding_jobs"
    SET "status" = 'CANCELLED',
        "lastError" = ${errorMessage(reason)},
        "updatedAt" = now()
    WHERE "id" = ${String(jobId)}::bigint
  `);
}

async function scheduleRetryOrFail(
  db: PrismaClient,
  job: ClaimedJob,
  error: unknown,
  maxAttempts: number,
): Promise<"retried" | "failed"> {
  const attempts = Number(job.attempts);
  const exhausted = attempts >= maxAttempts;
  const index = Math.max(0, Math.min(attempts - 1, BACKOFF_SECONDS.length - 1));
  const delaySeconds = BACKOFF_SECONDS[index] ?? BACKOFF_SECONDS[0];

  await db.$executeRaw(Prisma.sql`
    UPDATE "embedding_jobs"
    SET "status" = ${exhausted ? "FAILED" : "PENDING"},
        "nextRunAt" = now() + make_interval(secs => ${delaySeconds}),
        "lastError" = ${errorMessage(error)},
        "updatedAt" = now()
    WHERE "id" = ${String(job.id)}::bigint
  `);

  return exhausted ? "failed" : "retried";
}

function castVectorSql(dimensions: number): Prisma.Sql {
  return Prisma.raw(`vector(${assertDimensions(dimensions)})`);
}

async function upsertEmbedding(
  db: PrismaClient,
  args: {
    kind: ListingKind;
    listingId: string;
    organizationId: string;
    provider: EmbeddingProvider;
    contentHash: string;
    vector: EmbeddingVector;
  },
): Promise<void> {
  const { table, foreignKey } = EMBEDDING_TABLES[args.kind];
  const dimensions = assertDimensions(args.provider.dimensions);
  assertValidEmbedding(args.vector, dimensions);
  const literal = toVectorLiteral(args.vector);
  const vectorType = castVectorSql(dimensions);

  await db.$executeRaw(Prisma.sql`
    INSERT INTO ${table} (
      ${foreignKey},
      "organizationId",
      "model",
      "modelRevision",
      "dimensions",
      "contentHash",
      "embedding",
      "createdAt",
      "updatedAt"
    )
    VALUES (
      ${args.listingId},
      ${args.organizationId},
      ${args.provider.model},
      ${args.provider.modelRevision},
      ${dimensions},
      ${args.contentHash},
      ${literal}::${vectorType},
      now(),
      now()
    )
    ON CONFLICT (${foreignKey}, "model")
    DO UPDATE SET
      "organizationId" = EXCLUDED."organizationId",
      "modelRevision" = EXCLUDED."modelRevision",
      "dimensions" = EXCLUDED."dimensions",
      "contentHash" = EXCLUDED."contentHash",
      "embedding" = EXCLUDED."embedding",
      "updatedAt" = now()
  `);
}

export async function runWorkerOnce(
  options: RunWorkerOnceOptions,
): Promise<WorkerReport> {
  const {
    db,
    provider,
    batchSize: requestedBatchSize,
    maxAttempts = DEFAULT_MAX_ATTEMPTS,
    leaseMinutes = DEFAULT_LEASE_MINUTES,
    timeoutMs,
  } = options;

  assertDimensions(provider.dimensions);
  const batchSize = clampBatchSize(requestedBatchSize);
  const report: WorkerReport = {
    leased: 0,
    claimed: 0,
    done: 0,
    skipped: 0,
    cancelled: 0,
    retried: 0,
    failed: 0,
  };

  // Lease: jobs RUNNING cujo worker morreu voltam a PENDING.
  const leased = await db.$executeRaw(Prisma.sql`
    UPDATE "embedding_jobs"
    SET "status" = 'PENDING', "nextRunAt" = now(), "updatedAt" = now()
    WHERE "status" = 'RUNNING'
      AND "model" = ${provider.model}
      AND "updatedAt" < now() - make_interval(mins => ${leaseMinutes})
  `);
  report.leased = Number(leased);

  // Claim atómico: um único statement com FOR UPDATE SKIP LOCKED.
  const jobs = await db.$queryRaw<ClaimedJob[]>(Prisma.sql`
    WITH claimed AS (
      SELECT "id"
      FROM "embedding_jobs"
      WHERE "status" = 'PENDING'
        AND "nextRunAt" <= now()
        AND "model" = ${provider.model}
      ORDER BY "nextRunAt", "id"
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    )
    UPDATE "embedding_jobs" AS job
    SET "status" = 'RUNNING',
        "attempts" = job."attempts" + 1,
        "updatedAt" = now()
    FROM claimed
    WHERE job."id" = claimed."id"
    RETURNING
      job."id",
      job."listingKind",
      job."listingId",
      job."model",
      job."contentHash",
      job."attempts"
  `);
  report.claimed = jobs.length;

  for (const job of jobs) {
    const listing = await loadListing(db, job.listingKind, job.listingId);

    if (!listing || listing.status !== "ACTIVE") {
      await markCancelled(
        db,
        job.id,
        listing ? `listagem ${listing.status}` : "listagem inexistente",
      );
      report.cancelled += 1;
      continue;
    }

    const built = buildEmbeddingText({
      title: listing.title,
      description: listing.description,
      categoryName: listing.category.name,
      attributes: listing.attributes,
      model: provider.model,
      modelRevision: provider.modelRevision,
    });

    // O conteúdo mudou desde o enqueue: este job é obsoleto.
    if (built.contentHash !== job.contentHash) {
      await markCancelled(db, job.id, "contentHash obsoleto");
      report.cancelled += 1;
      continue;
    }

    const existing = await getExistingEmbedding(db as EnqueueDb, {
      kind: job.listingKind,
      listingId: job.listingId,
      model: provider.model,
    });

    if (
      existing &&
      existing.contentHash === job.contentHash &&
      existing.dimensions === provider.dimensions &&
      existing.modelRevision === provider.modelRevision
    ) {
      await markDone(db, job.id);
      report.skipped += 1;
      continue;
    }

    try {
      const vectors = await provider.embedDocuments([built.text], {
        timeoutMs,
      });
      const vector = vectors[0];

      if (!vector) {
        throw new Error("Provider não devolveu vetor para o documento.");
      }

      assertValidEmbedding(vector, provider.dimensions);
      await upsertEmbedding(db, {
        kind: job.listingKind,
        listingId: job.listingId,
        organizationId: listing.organizationId,
        provider,
        contentHash: job.contentHash,
        vector,
      });
      await markDone(db, job.id);
      report.done += 1;
    } catch (error) {
      const outcome = await scheduleRetryOrFail(db, job, error, maxAttempts);

      if (outcome === "failed") {
        report.failed += 1;
      } else {
        report.retried += 1;
      }
    }
  }

  return report;
}

export type RunWorkerUntilIdleOptions = RunWorkerOnceOptions & {
  maxBatches?: number;
  onBatch?: (report: WorkerReport) => void;
};

/** Processa até não haver jobs elegíveis (útil para backfill e `--once`). */
export async function runWorkerUntilIdle(
  options: RunWorkerUntilIdleOptions,
): Promise<WorkerReport> {
  const totals: WorkerReport = {
    leased: 0,
    claimed: 0,
    done: 0,
    skipped: 0,
    cancelled: 0,
    retried: 0,
    failed: 0,
  };
  const maxBatches = options.maxBatches ?? 10_000;

  for (let batch = 0; batch < maxBatches; batch += 1) {
    const report = await runWorkerOnce(options);

    for (const key of Object.keys(totals) as (keyof WorkerReport)[]) {
      totals[key] += report[key];
    }

    options.onBatch?.(report);

    if (report.claimed === 0) {
      break;
    }
  }

  return totals;
}
