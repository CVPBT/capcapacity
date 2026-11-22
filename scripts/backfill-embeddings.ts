import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { Prisma } from "../src/generated/prisma/client";
import { getPrisma } from "../src/server/db/client";
import {
  buildEmbeddingText,
  getEmbeddingConfig,
  getEmbeddingProvider,
} from "../src/server/modules/embeddings";
import { enqueueListingInTransaction } from "../src/server/modules/embeddings/service";
import type {
  ListingKind,
  ListingStatus,
} from "../src/server/modules/embeddings/types";
import { runWorkerUntilIdle } from "../src/server/modules/embeddings/worker";
import { parseCliArgs } from "./lib/cli";

type BackfillListing = {
  id: string;
  organizationId: string;
  title: string;
  description: string | null;
  attributes: unknown;
  status: string;
  category: { name: string };
};

type KindReport = {
  selected: number;
  enqueued: number;
  unchanged: number;
  notActive: number;
  disabled: number;
  errors: number;
};

type Coverage = {
  kind: ListingKind;
  active: number;
  embedded: number;
  missing: number;
  coveragePct: number;
};

const args = parseCliArgs();
const config = getEmbeddingConfig();
const provider = getEmbeddingProvider(config);
const db = getPrisma();

if (!config.vectorEnabled) {
  throw new Error(
    "SEARCH_VECTOR_ENABLED=false: o backfill não enfileira jobs (rollback por flag).",
  );
}

const limit = Math.max(1, Math.trunc(args.number("limit", 500)));
const batchSize = Math.max(1, Math.trunc(args.number("batch", 16)));
const maxUsd = args.number("max-usd", 5);
const requestedModel = args.get("model");
const dryRun = args.has("dry-run");
const processJobs = !args.has("no-process") && !dryRun;
const requestedKind = args.get("kind") ?? "all";

if (requestedModel && requestedModel !== provider.model) {
  throw new Error(
    `--model=${requestedModel} não coincide com EMBEDDING_MODEL=${provider.model}.`,
  );
}

if (!["all", "offer", "need"].includes(requestedKind)) {
  throw new Error("--kind deve ser all, offer ou need.");
}

const kinds: ListingKind[] =
  requestedKind === "all" ? ["offer", "need"] : [requestedKind as ListingKind];

function estimateTokens(text: string): number {
  // Aproximação conservadora usada apenas para o orçamento.
  return Math.ceil(text.length / 4);
}

async function listActive(
  kind: ListingKind,
  take: number,
): Promise<BackfillListing[]> {
  if (kind === "offer") {
    return db.offer.findMany({
      where: { status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      take,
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

  return db.need.findMany({
    where: { status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    take,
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

async function coverageFor(kind: ListingKind): Promise<Coverage> {
  const table =
    kind === "offer"
      ? Prisma.raw('"offer_embeddings"')
      : Prisma.raw('"need_embeddings"');
  const foreignKey =
    kind === "offer" ? Prisma.raw('"offerId"') : Prisma.raw('"needId"');
  const listings =
    kind === "offer" ? Prisma.raw('"offers"') : Prisma.raw('"needs"');

  const rows = await db.$queryRaw<
    Array<{ active: bigint | number; embedded: bigint | number }>
  >(Prisma.sql`
    SELECT
      count(*) AS "active",
      count(embedding."id") AS "embedded"
    FROM ${listings} AS listing
    LEFT JOIN ${table} AS embedding
      ON embedding.${foreignKey} = listing."id"
      AND embedding."model" = ${provider.model}
    WHERE listing."status" = 'ACTIVE'
  `);

  const row = rows[0];
  const active = Number(row?.active ?? 0);
  const embedded = Number(row?.embedded ?? 0);

  return {
    kind,
    active,
    embedded,
    missing: Math.max(0, active - embedded),
    coveragePct: active === 0 ? 100 : (embedded / active) * 100,
  };
}

async function main(): Promise<void> {
  const startedAt = performance.now();
  const perKind = Math.ceil(limit / kinds.length);
  const selected: Array<{ kind: ListingKind; listing: BackfillListing }> = [];

  for (const kind of kinds) {
    const listings = await listActive(kind, perKind);

    for (const listing of listings) {
      selected.push({ kind, listing });
    }
  }

  let estimatedTokens = 0;

  for (const { listing } of selected) {
    const built = buildEmbeddingText({
      title: listing.title,
      description: listing.description,
      categoryName: listing.category.name,
      attributes: listing.attributes,
      model: provider.model,
      modelRevision: provider.modelRevision,
    });
    estimatedTokens += estimateTokens(built.text);
  }

  const estimatedCostUsd =
    (estimatedTokens / 1_000_000) * provider.costPerMillionTokensUsd;

  console.log(
    JSON.stringify(
      {
        phase: "plan",
        provider: provider.id,
        model: provider.model,
        modelRevision: provider.modelRevision,
        dimensions: provider.dimensions,
        selected: selected.length,
        estimatedTokens,
        estimatedCostUsd,
        maxUsd,
        dryRun,
      },
      null,
      2,
    ),
  );

  if (estimatedCostUsd > maxUsd) {
    throw new Error(
      `Orçamento excedido: estimado $${estimatedCostUsd.toFixed(4)} > --max-usd ${maxUsd}.`,
    );
  }

  if (dryRun) {
    return;
  }

  const report: Record<ListingKind, KindReport> = {
    offer: {
      selected: 0,
      enqueued: 0,
      unchanged: 0,
      notActive: 0,
      disabled: 0,
      errors: 0,
    },
    need: {
      selected: 0,
      enqueued: 0,
      unchanged: 0,
      notActive: 0,
      disabled: 0,
      errors: 0,
    },
  };

  let processed = 0;

  for (const { kind, listing } of selected) {
    report[kind].selected += 1;

    try {
      const result = await enqueueListingInTransaction(db, {
        kind,
        listingId: listing.id,
        organizationId: listing.organizationId,
        title: listing.title,
        description: listing.description,
        categoryName: listing.category.name,
        attributes: listing.attributes,
        status: listing.status as ListingStatus,
      });

      report[kind][
        result.status === "not-active" ? "notActive" : result.status
      ] += 1;
    } catch (error) {
      report[kind].errors += 1;
      console.error(
        `Falha ao enfileirar ${kind} ${listing.id}:`,
        error instanceof Error ? error.message : error,
      );
    }

    processed += 1;

    if (processed % 100 === 0) {
      console.log(`Enfileirados ${processed}/${selected.length}…`);
    }
  }

  let workerReport = null;

  if (processJobs) {
    workerReport = await runWorkerUntilIdle({
      db,
      provider,
      batchSize,
      onBatch: (batch) => {
        if (batch.done > 0 || batch.failed > 0) {
          console.log(
            `Worker: done=${batch.done} failed=${batch.failed} retried=${batch.retried} cancelled=${batch.cancelled}`,
          );
        }
      },
    });
  }

  const coverage: Coverage[] = [];

  for (const kind of kinds) {
    coverage.push(await coverageFor(kind));
  }

  const pendingRows = await db.$queryRaw<Array<{ pending: bigint | number }>>(
    Prisma.sql`
      SELECT count(*) AS "pending"
      FROM "embedding_jobs"
      WHERE "model" = ${provider.model} AND "status" = 'PENDING'
    `,
  );
  const pending = Number(pendingRows[0]?.pending ?? 0);
  const durationMs = performance.now() - startedAt;

  const summary = {
    phase: "result",
    startedAt: new Date(Date.now() - durationMs).toISOString(),
    durationMs: Math.round(durationMs),
    selected: selected.length,
    enqueued: report.offer.enqueued + report.need.enqueued,
    unchanged: report.offer.unchanged + report.need.unchanged,
    notActive: report.offer.notActive + report.need.notActive,
    errors: report.offer.errors + report.need.errors,
    estimatedTokens,
    estimatedCostUsd,
    worker: workerReport,
    pending,
    coverage,
    report,
  };

  console.log(JSON.stringify(summary, null, 2));

  const reportPath = args.get("report");

  if (reportPath) {
    await writeFile(
      reportPath,
      `${JSON.stringify(summary, null, 2)}\n`,
      "utf8",
    );
    console.log(`Relatório escrito em ${reportPath}`);
  }

  if (
    summary.errors > 0 ||
    (workerReport?.failed ?? 0) > 0 ||
    (processJobs && coverage.some((entry) => entry.missing > 0))
  ) {
    process.exitCode = 1;
  }
}

try {
  await main();
} finally {
  await db.$disconnect();
}
