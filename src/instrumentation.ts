import type { Instrumentation } from "next";

function newRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const value = headers[name] ?? headers[name.toLowerCase()];

  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

// Corre no arranque do servidor Node (não no build). Em produção, a falta de
// configuração essencial impede o arranque em vez de falhar no primeiro pedido.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  const [{ requireServerEnv }, { logger }] = await Promise.all([
    import("./env"),
    import("./server/platform/logger"),
  ]);

  try {
    requireServerEnv();
  } catch (error) {
    logger.error("server.env_invalid", { error });
    throw error;
  }

  logger.info("server.started", {
    nodeEnv: process.env.NODE_ENV,
    appEnv: process.env.APP_ENV,
    release: process.env.APP_VERSION,
    rateLimitStore: "memory",
  });
}

// Erros não tratados em Server Components, route handlers, Server Actions e
// proxy. Não registamos headers/cookies nem query strings (podem conter PII).
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  const requestId =
    headerValue(request.headers, "x-request-id")?.slice(0, 128) ??
    newRequestId();
  const { errorTracker } = await import("./server/platform/error-tracking");

  await errorTracker.captureException(error, {
    requestId,
    path: request.path.split("?")[0]?.slice(0, 512),
    method: request.method,
    routerKind: context.routerKind,
    routePath: context.routePath,
    routeType: context.routeType,
  });
};
