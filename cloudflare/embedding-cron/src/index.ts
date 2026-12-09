type Env = {
  APP_URL: string;
  CRON_SECRET: string;
};

type ScheduledController = {
  cron: string;
  scheduledTime: number;
};

type ExecutionContext = {
  waitUntil(promise: Promise<unknown>): void;
};

async function triggerEmbeddingCron(env: Env): Promise<void> {
  if (!env.APP_URL || !env.CRON_SECRET) {
    throw new Error("APP_URL e CRON_SECRET são obrigatórios.");
  }

  const url = `${env.APP_URL.replace(/\/+$/, "")}/api/cron/embeddings`;
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${env.CRON_SECRET}`,
    },
  });
  const body = await response.text();

  if (!response.ok) {
    console.error(
      "embedding-cron.failed",
      response.status,
      body.slice(0, 1000),
    );
    throw new Error(`Embedding cron respondeu ${response.status}.`);
  }

  console.log("embedding-cron.ok", body.slice(0, 1000));
}

export default {
  async scheduled(
    _controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(
      triggerEmbeddingCron(env).catch((error: unknown) => {
        console.error("embedding-cron.unhandled", error);
      }),
    );
  },
};
