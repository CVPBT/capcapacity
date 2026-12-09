/**
 * Worker da Cloudflare para a CapCapacity.
 *
 * Tem dois papéis:
 * - `fetch`: proxy autenticado para o Workers AI. A Vercel chama este Worker
 *   com `Authorization: Bearer <EMBEDDING_PROXY_SECRET>` e ele executa o
 *   modelo com o binding `AI`, sem precisar de um API token da Cloudflare.
 * - `scheduled`: quando o cron for ativado, chama a rota protegida da Vercel
 *   para processar os jobs de embedding pendentes.
 *
 * O cron não é ativado por este ficheiro: o schedule é configurado à parte
 * (`wrangler triggers`/dashboard) quando quisermos ligar o processamento
 * automático.
 */

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

function embeddingData(result: unknown): unknown[] {
  if (Array.isArray(result)) {
    return result;
  }

  const payload = result as
    | { data?: unknown[]; result?: { data?: unknown[] } }
    | null
    | undefined;

  return payload?.data ?? payload?.result?.data ?? [];
}

async function runModel(
  env: { AI: { run: (model: string, input: unknown) => Promise<unknown> } },
  model: string,
  body: { input?: unknown } & Record<string, unknown>,
): Promise<unknown> {
  try {
    return await env.AI.run(model, body);
  } catch (error) {
    // O binding e a API REST usam nomes de input ligeiramente diferentes.
    if (Array.isArray(body.input)) {
      return await env.AI.run(model, { text: body.input });
    }

    throw error;
  }
}

export default {
  async fetch(
    request: Request,
    env: {
      AI: { run: (model: string, input: unknown) => Promise<unknown> };
      EMBEDDING_PROXY_SECRET?: string;
    },
  ): Promise<Response> {
    if (request.method !== "POST") {
      return json({ error: "method-not-allowed" }, 405);
    }

    const authorization = request.headers.get("authorization") ?? "";

    if (
      !env.EMBEDDING_PROXY_SECRET ||
      authorization !== `Bearer ${env.EMBEDDING_PROXY_SECRET}`
    ) {
      return json({ error: "unauthorized" }, 401);
    }

    const url = new URL(request.url);
    const match = url.pathname.match(/^\/accounts\/[^/]+\/ai\/run\/(.+)$/);

    if (!match) {
      return json({ error: "not-found" }, 404);
    }

    const model = decodeURIComponent(match[1]);

    let body: { input?: unknown } & Record<string, unknown>;

    try {
      body = (await request.json()) as typeof body;
    } catch {
      return json({ error: "invalid-json" }, 400);
    }

    try {
      const result = await runModel(env, model, body);

      return json({
        result: { data: embeddingData(result) },
        success: true,
        errors: [],
        messages: [],
      });
    } catch (error) {
      return json({ error: String(error).slice(0, 1000) }, 500);
    }
  },

  async scheduled(
    _controller: { cron: string; scheduledTime: number },
    env: { APP_URL?: string; CRON_SECRET?: string },
    ctx: { waitUntil: (promise: Promise<unknown>) => void },
  ): Promise<void> {
    const run = async () => {
      if (!env.APP_URL || !env.CRON_SECRET) {
        throw new Error("APP_URL e CRON_SECRET são obrigatórios.");
      }

      const response = await fetch(
        `${env.APP_URL.replace(/\/+$/, "")}/api/cron/embeddings`,
        {
          headers: {
            Authorization: `Bearer ${env.CRON_SECRET}`,
          },
        },
      );
      const body = await response.text();

      if (!response.ok) {
        throw new Error(
          `Embedding cron respondeu ${response.status}: ${body.slice(0, 500)}`,
        );
      }

      console.log("embedding-cron.ok", body.slice(0, 500));
    };

    ctx.waitUntil(
      run().catch((error: unknown) => {
        console.error("embedding-cron.unhandled", error);
      }),
    );
  },
};
