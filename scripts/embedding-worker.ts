import "dotenv/config";
import { getPrisma } from "../src/server/db/client";
import {
  getEmbeddingConfig,
  getEmbeddingProvider,
} from "../src/server/modules/embeddings";
import { runWorkerUntilIdle } from "../src/server/modules/embeddings/worker";
import { parseCliArgs } from "./lib/cli";

const args = parseCliArgs();
const config = getEmbeddingConfig();
const db = getPrisma();
const provider = getEmbeddingProvider(config);
const batchSize = args.number("batch", 16);
const intervalSeconds = Math.max(1, args.number("interval", 15));
const requestedModel = args.get("model");

if (requestedModel && requestedModel !== provider.model) {
  throw new Error(
    `--model=${requestedModel} não coincide com EMBEDDING_MODEL=${provider.model}.`,
  );
}

let stopping = false;

process.on("SIGINT", () => {
  stopping = true;
  console.log("\nA terminar após o lote atual…");
});

function printReport(report: {
  leased: number;
  claimed: number;
  done: number;
  skipped: number;
  cancelled: number;
  retried: number;
  failed: number;
}): void {
  console.log(
    JSON.stringify({
      at: new Date().toISOString(),
      model: provider.model,
      dimensions: provider.dimensions,
      ...report,
    }),
  );
}

async function main(): Promise<void> {
  const loop = args.has("loop") && !args.has("once");

  console.log(
    `Worker de embeddings: provider=${provider.id} model=${provider.model} dims=${provider.dimensions} batch=${batchSize} ${loop ? `loop=${intervalSeconds}s` : "once"}`,
  );

  if (!loop) {
    const report = await runWorkerUntilIdle({
      db,
      provider,
      batchSize,
    });

    printReport(report);

    if (report.failed > 0) {
      process.exitCode = 1;
    }

    return;
  }

  while (!stopping) {
    const report = await runWorkerUntilIdle({
      db,
      provider,
      batchSize,
    });
    printReport(report);

    if (stopping) {
      break;
    }

    await new Promise((resolve) =>
      setTimeout(resolve, intervalSeconds * 1_000),
    );
  }
}

try {
  await main();
} finally {
  await db.$disconnect();
}
