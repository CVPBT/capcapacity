import "dotenv/config";
import { readFile, writeFile } from "node:fs/promises";
import { Prisma } from "../src/generated/prisma/client";
import { getPrisma } from "../src/server/db/client";
import {
  getEmbeddingConfig,
  getEmbeddingProvider,
} from "../src/server/modules/embeddings";
import type { ListingKind } from "../src/server/modules/embeddings/types";
import { hybridSearch } from "../src/server/modules/search/hybrid";
import { vectorSearch } from "../src/server/modules/search/vector";
import { parseCliArgs } from "./lib/cli";

type Judgment = {
  listingId: string;
  rel: number;
  judge?: string;
};

type GoldenQuery = {
  id: string;
  query: string;
  lang?: string;
  class: string;
  mustHave?: string[];
  notes?: string;
  judgments: Judgment[];
};

type GoldenSet = {
  version: string;
  description?: string;
  queries: GoldenQuery[];
};

type SystemName = "lexical" | "vector" | "hybrid";

type QueryRun = {
  queryId: string;
  query: string;
  queryClass: string;
  system: SystemName;
  ids: string[];
  count: number;
  latencyMs: number;
  ndcg: number | null;
  recall: number | null;
  mrr: number | null;
  zeroResult: boolean;
};

type MetricSummary = {
  mean: number | null;
  ciLow: number | null;
  ciHigh: number | null;
  n: number;
};

const RELEVANT_THRESHOLD = 2;
const DEFAULT_K = 10;

const args = parseCliArgs();
const config = getEmbeddingConfig();
const provider = getEmbeddingProvider(config);
const db = getPrisma();
const queriesPath = args.get("queries") ?? "docs/eval/golden-set.v1.json";
const k = Math.max(1, Math.trunc(args.number("k", DEFAULT_K)));
const repeats = Math.max(1, Math.trunc(args.number("repeats", 3)));
const systems = args.list("systems", [
  "lexical",
  "vector",
  "hybrid",
]) as SystemName[];
const csvPath = args.get("csv");
const jsonPath = args.get("json-out");
const requestedModel = args.get("model");

if (requestedModel && requestedModel !== provider.model) {
  throw new Error(
    `--model=${requestedModel} não coincide com EMBEDDING_MODEL=${provider.model}.`,
  );
}

for (const system of systems) {
  if (!["lexical", "vector", "hybrid"].includes(system)) {
    throw new Error(`Sistema desconhecido: ${system}`);
  }
}

function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );

  return sorted[index] ?? null;
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function xorshift(seed: number): () => number {
  let state = seed >>> 0;

  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4_294_967_296;
  };
}

function bootstrapCi(
  values: readonly number[],
  iterations = 1_000,
): MetricSummary {
  if (values.length === 0) {
    return { mean: null, ciLow: null, ciHigh: null, n: 0 };
  }

  const point = mean(values);
  const random = xorshift(0xc0ffee);
  const means: number[] = [];

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    let sum = 0;

    for (let index = 0; index < values.length; index += 1) {
      const sample = values[Math.floor(random() * values.length)];
      sum += sample ?? 0;
    }

    means.push(sum / values.length);
  }

  means.sort((left, right) => left - right);

  return {
    mean: point,
    ciLow: means[Math.floor(0.025 * means.length)] ?? null,
    ciHigh: means[Math.floor(0.975 * means.length)] ?? null,
    n: values.length,
  };
}

function judgmentMap(query: GoldenQuery): Map<string, number> {
  const map = new Map<string, number>();

  for (const judgment of query.judgments ?? []) {
    if (
      typeof judgment.listingId === "string" &&
      Number.isInteger(judgment.rel) &&
      judgment.rel >= 0 &&
      judgment.rel <= 3
    ) {
      map.set(judgment.listingId, judgment.rel);
    }
  }

  return map;
}

function dcgAtK(gains: readonly number[]): number {
  return gains.reduce(
    (sum, gain, index) => sum + gain / Math.log2(index + 2),
    0,
  );
}

function ndcgAtK(
  ids: readonly string[],
  judgments: Map<string, number>,
): number | null {
  const relevant = Array.from(judgments.values()).filter(
    (rel) => rel >= RELEVANT_THRESHOLD,
  );

  if (relevant.length === 0) {
    return null;
  }

  const gains = ids
    .slice(0, k)
    .map((id) => judgments.get(id) ?? 0)
    .map((rel) => 2 ** rel - 1);
  const ideal = [...relevant]
    .sort((left, right) => right - left)
    .slice(0, k)
    .map((rel) => 2 ** rel - 1);

  return dcgAtK(gains) / dcgAtK(ideal);
}

function recallAtK(
  ids: readonly string[],
  judgments: Map<string, number>,
): number | null {
  const relevant = new Set(
    Array.from(judgments.entries())
      .filter(([, rel]) => rel >= RELEVANT_THRESHOLD)
      .map(([id]) => id),
  );

  if (relevant.size === 0) {
    return null;
  }

  let found = 0;

  for (const id of ids.slice(0, k)) {
    if (relevant.has(id)) {
      found += 1;
    }
  }

  return found / relevant.size;
}

function mrrAtK(
  ids: readonly string[],
  judgments: Map<string, number>,
): number | null {
  const hasRelevant = Array.from(judgments.values()).some(
    (rel) => rel >= RELEVANT_THRESHOLD,
  );

  if (!hasRelevant) {
    return null;
  }

  const index = ids
    .slice(0, k)
    .findIndex((id) => (judgments.get(id) ?? 0) >= RELEVANT_THRESHOLD);

  return index === -1 ? 0 : 1 / (index + 1);
}

async function evalLexical(argsForQuery: {
  kind: ListingKind;
  query: string;
  limit: number;
  categoryId?: string | null;
}): Promise<string[]> {
  const table =
    argsForQuery.kind === "offer"
      ? Prisma.raw('"offers"')
      : Prisma.raw('"needs"');
  const categoryId = argsForQuery.categoryId ?? null;

  // Baseline lexical independente (não importa o módulo do Workstream A).
  // Usa FTS pt-PT + trigram sobre o título; os filtros ficam no CTE.
  const rows = await db.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    WITH params AS (
      SELECT lower(unaccent(${argsForQuery.query})) AS q
    ),
    docs AS (
      SELECT
        listing."id",
        listing."categoryId",
        setweight(
          to_tsvector('portuguese', unaccent(coalesce(listing."title", ''))),
          'A'
        ) ||
        setweight(
          to_tsvector('portuguese', unaccent(coalesce(listing."description", ''))),
          'B'
        ) AS document,
        lower(unaccent(coalesce(listing."title", ''))) AS title_norm
      FROM ${table} AS listing
      WHERE listing."status" = 'ACTIVE'
        AND (${categoryId}::text IS NULL OR listing."categoryId" = ${categoryId}::text)
    )
    SELECT
      docs."id",
      ts_rank_cd(
        docs.document,
        websearch_to_tsquery('portuguese', params.q)
      ) + 0.25 * similarity(docs.title_norm, params.q) AS "score"
    FROM docs, params
    WHERE docs.document @@ websearch_to_tsquery('portuguese', params.q)
       OR docs.title_norm % params.q
    ORDER BY "score" DESC, docs."id" ASC
    LIMIT ${argsForQuery.limit}
  `);

  return rows.map((row) => row.id);
}

async function coverage(): Promise<
  Array<{ kind: ListingKind; active: number; embedded: number }>
> {
  const result: Array<{ kind: ListingKind; active: number; embedded: number }> =
    [];

  for (const kind of ["offer", "need"] as const) {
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

    result.push({
      kind,
      active: Number(rows[0]?.active ?? 0),
      embedded: Number(rows[0]?.embedded ?? 0),
    });
  }

  return result;
}

async function runSystem(
  system: SystemName,
  query: GoldenQuery,
): Promise<{ ids: string[]; latencyMs: number }> {
  const kind: ListingKind = "offer";
  const startedAt = performance.now();

  if (system === "lexical") {
    const ids = await evalLexical({
      kind,
      query: query.query,
      limit: k,
    });

    return { ids, latencyMs: performance.now() - startedAt };
  }

  const embedding = await provider.embedQuery(query.query);

  if (system === "vector") {
    const result = await vectorSearch({
      db,
      kind,
      queryEmbedding: embedding,
      model: provider.model,
      dimensions: provider.dimensions,
      limit: k,
      scope: "public",
    });

    return {
      ids: result.items.map((item) => item.id),
      latencyMs: performance.now() - startedAt,
    };
  }

  const result = await hybridSearch({
    db,
    kind,
    query: query.query,
    lexicalSearch: async ({ limit }) =>
      (await evalLexical({ kind, query: query.query, limit })).map((id) => ({
        id,
      })),
    model: provider.model,
    dimensions: provider.dimensions,
    limit: k,
    scope: "public",
    provider,
    queryEmbedding: embedding,
    vectorEnabled: true,
    hybridEnabled: true,
  });

  return {
    ids: result.items.map((item) => item.id),
    latencyMs: performance.now() - startedAt,
  };
}

function n(value: number | null): string {
  return value === null ? "N/A" : value.toFixed(3);
}

function csvEscape(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

async function main(): Promise<void> {
  const golden = JSON.parse(await readFile(queriesPath, "utf8")) as GoldenSet;

  if (!Array.isArray(golden.queries) || golden.queries.length === 0) {
    throw new Error(`${queriesPath} não contém queries.`);
  }

  const judgedQueries = golden.queries.filter(
    (query) => (query.judgments ?? []).length > 0,
  ).length;

  console.log(
    JSON.stringify(
      {
        goldenSet: queriesPath,
        version: golden.version,
        queries: golden.queries.length,
        judgedQueries,
        provider: provider.id,
        model: provider.model,
        dimensions: provider.dimensions,
        k,
        repeats,
        systems,
      },
      null,
      2,
    ),
  );

  const coverageReport = await coverage();
  console.log("Cobertura de embeddings:", JSON.stringify(coverageReport));

  if (coverageReport.some((entry) => entry.embedded === 0)) {
    console.warn(
      "AVISO: não há embeddings para um dos tipos; vector/hybrid devolverão 0 resultados. Corre o backfill antes da avaliação.",
    );
  }

  // Warm-up: carrega o modelo e prepara o plano antes de medir.
  const warmup = golden.queries[0];

  if (warmup) {
    await runSystem("lexical", warmup);
    if (systems.includes("vector") || systems.includes("hybrid")) {
      await runSystem("vector", warmup);
    }
  }

  const runs: QueryRun[] = [];
  const latencies = new Map<SystemName, number[]>();

  for (const system of systems) {
    latencies.set(system, []);
  }

  for (const query of golden.queries) {
    const judgments = judgmentMap(query);

    for (const system of systems) {
      let ids: string[] = [];
      let latencyMs = 0;
      let failure: string | null = null;

      try {
        const result = await runSystem(system, query);
        ids = result.ids;
        latencyMs = result.latencyMs;
      } catch (error) {
        failure = error instanceof Error ? error.message : String(error);
      }

      for (let repeat = 1; repeat < repeats; repeat += 1) {
        try {
          const result = await runSystem(system, query);
          latencies.get(system)?.push(result.latencyMs);
        } catch {
          // A primeira execução já registou o erro; não duplicar.
          break;
        }
      }

      latencies.get(system)?.push(latencyMs);
      runs.push({
        queryId: query.id,
        query: query.query,
        queryClass: query.class,
        system,
        ids,
        count: ids.length,
        latencyMs,
        ndcg: ndcgAtK(ids, judgments),
        recall: recallAtK(ids, judgments),
        mrr: mrrAtK(ids, judgments),
        zeroResult: ids.length === 0,
      });

      if (failure) {
        console.error(`ERRO ${system} "${query.query}": ${failure}`);
      }
    }
  }

  const classes = Array.from(
    new Set(golden.queries.map((query) => query.class)),
  ).sort();

  console.log("\nResumo por sistema:");
  console.log(
    "system  nDCG@10  recall@10  MRR   zero-result  p50(ms)  p95(ms)  n",
  );

  const summaryBySystem = new Map<SystemName, Record<string, MetricSummary>>();

  for (const system of systems) {
    const systemRuns = runs.filter((run) => run.system === system);
    const nValues = systemRuns
      .map((run) => run.ndcg)
      .filter((value): value is number => value !== null);
    const recallValues = systemRuns
      .map((run) => run.recall)
      .filter((value): value is number => value !== null);
    const mrrValues = systemRuns
      .map((run) => run.mrr)
      .filter((value): value is number => value !== null);
    const zeroResultRate =
      systemRuns.length === 0
        ? null
        : systemRuns.filter((run) => run.zeroResult).length / systemRuns.length;
    const systemLatencies = latencies.get(system) ?? [];

    summaryBySystem.set(system, {
      ndcg: bootstrapCi(nValues),
      recall: bootstrapCi(recallValues),
      mrr: bootstrapCi(mrrValues),
      zeroResult: {
        mean: zeroResultRate,
        ciLow: null,
        ciHigh: null,
        n: systemRuns.length,
      },
      p50: {
        mean: percentile(systemLatencies, 50),
        ciLow: null,
        ciHigh: null,
        n: systemLatencies.length,
      },
      p95: {
        mean: percentile(systemLatencies, 95),
        ciLow: null,
        ciHigh: null,
        n: systemLatencies.length,
      },
    });

    const summary = summaryBySystem.get(system);

    console.log(
      [
        system.padEnd(7),
        n(summary?.ndcg.mean ?? null).padEnd(8),
        n(summary?.recall.mean ?? null).padEnd(10),
        n(summary?.mrr.mean ?? null).padEnd(6),
        n(summary?.zeroResult.mean ?? null).padEnd(12),
        n(summary?.p50.mean ?? null).padEnd(8),
        n(summary?.p95.mean ?? null).padEnd(8),
        systemRuns.length,
      ].join(" "),
    );
  }

  if (judgedQueries === 0) {
    console.log(
      "\nJUDGMENTS: 0 — nDCG@10, recall@10 e MRR são N/A. Não há julgamentos humanos; nenhum número de relevância foi inventado.",
    );
  }

  console.log("\nResumo por classe:");
  console.log(
    "class           system   nDCG    recall  MRR     zero-result  n",
  );

  for (const queryClass of classes) {
    for (const system of systems) {
      const classRuns = runs.filter(
        (run) => run.system === system && run.queryClass === queryClass,
      );
      const metric = (key: "ndcg" | "recall" | "mrr") => {
        const values = classRuns
          .map((run) => run[key])
          .filter((value): value is number => value !== null);

        return values.length === 0 ? "N/A" : n(mean(values));
      };
      const zero =
        classRuns.length === 0
          ? "N/A"
          : n(
              classRuns.filter((run) => run.zeroResult).length /
                classRuns.length,
            );

      console.log(
        [
          queryClass.padEnd(15),
          system.padEnd(8),
          metric("ndcg").padEnd(7),
          metric("recall").padEnd(7),
          metric("mrr").padEnd(7),
          zero.padEnd(12),
          classRuns.length,
        ].join(" "),
      );
    }
  }

  console.log("\nDetalhe por consulta:");
  console.log("id  class  system  count  latency(ms)  nDCG  recall  MRR  top");

  for (const run of runs) {
    console.log(
      [
        String(run.queryId).padEnd(4),
        run.queryClass.padEnd(14),
        run.system.padEnd(7),
        String(run.count).padEnd(5),
        run.latencyMs.toFixed(1).padEnd(11),
        n(run.ndcg).padEnd(5),
        n(run.recall).padEnd(7),
        n(run.mrr).padEnd(4),
        run.ids.slice(0, 5).join(","),
      ].join(" "),
    );
  }

  if (csvPath) {
    const header =
      "query_id,system,class,query,count,latency_ms,ndcg_at_10,recall_at_10,mrr,zero_result,top_ids";
    const lines = runs.map((run) =>
      [
        run.queryId,
        run.system,
        run.queryClass,
        csvEscape(run.query),
        run.count,
        run.latencyMs.toFixed(3),
        run.ndcg ?? "",
        run.recall ?? "",
        run.mrr ?? "",
        run.zeroResult,
        csvEscape(run.ids.join("|")),
      ].join(","),
    );

    await writeFile(csvPath, `${[header, ...lines].join("\n")}\n`, "utf8");
    console.log(`\nCSV escrito em ${csvPath}`);
  }

  if (jsonPath) {
    const output = {
      generatedAt: new Date().toISOString(),
      goldenSet: golden.version,
      provider: provider.id,
      model: provider.model,
      dimensions: provider.dimensions,
      k,
      coverage: coverageReport,
      summary: Object.fromEntries(
        Array.from(summaryBySystem.entries()).map(([system, summary]) => [
          system,
          {
            ndcg: summary.ndcg,
            recall: summary.recall,
            mrr: summary.mrr,
            zeroResult: summary.zeroResult,
            p50: summary.p50,
            p95: summary.p95,
          },
        ]),
      ),
      runs,
    };

    await writeFile(jsonPath, `${JSON.stringify(output, null, 2)}\n`, "utf8");
    console.log(`JSON escrito em ${jsonPath}`);
  }

  if (
    coverageReport.some((entry) => entry.embedded === 0) &&
    (systems.includes("vector") || systems.includes("hybrid"))
  ) {
    process.exitCode = 2;
  }
}

try {
  await main();
} finally {
  await db.$disconnect();
}
