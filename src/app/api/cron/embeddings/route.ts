import { connection, NextResponse } from "next/server";
import { getPrisma } from "@/server/db/client";
import { CloudflareEmbeddingProvider } from "@/server/modules/embeddings/cloudflare";
import { getEmbeddingConfig } from "@/server/modules/embeddings/config";
import { runWorkerOnce } from "@/server/modules/embeddings/worker";

export const maxDuration = 30;

// O worker atual chama o provider uma vez por job; mantemos o lote pequeno
// para caber no tempo máximo da função e deixar o resto para a próxima ronda.
const BATCH_SIZE = 8;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(request: Request) {
  await connection();

  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    return json({ error: "cron-not-configured" }, 500);
  }

  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return json({ error: "unauthorized" }, 401);
  }

  const config = getEmbeddingConfig();

  if (!config.vectorEnabled) {
    return json({ ok: true, skipped: "vector-disabled" });
  }

  if (config.provider !== "cloudflare") {
    return json(
      {
        error: "provider-not-supported",
        detail:
          "Este cron só suporta o provider Cloudflare; o modelo local não deve correr na Vercel.",
      },
      400,
    );
  }

  const provider = new CloudflareEmbeddingProvider({
    accountId: config.cloudflareAccountId,
    apiToken: config.cloudflareApiToken,
    baseUrl: config.cloudflareApiBaseUrl,
    model: config.model,
    modelRevision: config.modelRevision,
    dimensions: config.dimensions,
    timeoutMs: config.timeoutMs,
  });

  try {
    const report = await runWorkerOnce({
      db: getPrisma(),
      provider,
      batchSize: BATCH_SIZE,
      timeoutMs: config.timeoutMs,
    });

    return json({
      ok: true,
      provider: provider.id,
      model: provider.model,
      report,
    });
  } catch (error) {
    console.error("embedding-cron.failed", error);

    return json({ error: "cron-failed" }, 500);
  }
}
