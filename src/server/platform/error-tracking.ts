// Interface de error tracking.
//
// Por omissão não há fornecedor: os erros ficam no log estruturado. Se
// `SENTRY_DSN` estiver definido, os eventos são enviados para a API de
// ingestão do Sentry por HTTP, sem adicionar o SDK como dependência.
//
// O envio é best-effort: falhas de rede nunca rebentam o pedido e nenhum
// segredo/PII é incluído no evento.

import {
  createLogger,
  type LogContext,
  type Logger,
  redact,
  sanitizeString,
} from "./logger";

export type ErrorContext = LogContext;

export type ErrorTracker = {
  captureException(error: unknown, context?: ErrorContext): Promise<void>;
  captureMessage(message: string, context?: ErrorContext): Promise<void>;
  readonly enabled: boolean;
};

export type ErrorTrackerOptions = {
  dsn?: string;
  environment?: string;
  release?: string;
  fetchImpl?: typeof fetch;
  logger?: Logger;
  timeoutMs?: number;
};

type SentryTarget = {
  endpoint: string;
  auth: string;
};

function parseSentryDsn(dsn: string | undefined): SentryTarget | null {
  if (!dsn) {
    return null;
  }

  try {
    const url = new URL(dsn);
    const projectId = url.pathname.replace(/^\/+/, "");

    if (!url.username || !projectId) {
      return null;
    }

    const endpoint = `${url.protocol}//${url.host}/api/${projectId}/store/`;
    const auth = [
      "Sentry sentry_version=7",
      "sentry_client=capcapacity/0.1.0",
      `sentry_key=${url.username}`,
    ].join(", ");

    return { endpoint, auth };
  } catch {
    return null;
  }
}

function safeRecord(value: unknown): Record<string, unknown> {
  const redacted = redact(value);

  if (redacted && typeof redacted === "object" && !Array.isArray(redacted)) {
    return redacted as Record<string, unknown>;
  }

  return {};
}

function tagsFromContext(context: ErrorContext): Record<string, string> {
  const tags: Record<string, string> = {};

  for (const key of ["requestId", "routePath", "routeType", "routerKind"]) {
    const value = context[key];

    if (typeof value === "string" && value.length > 0) {
      tags[key] = value.slice(0, 200);
    }
  }

  return tags;
}

function newEventId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID().replace(/-/g, "");
  }

  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
}

export function createErrorTracker(
  options: ErrorTrackerOptions = {},
): ErrorTracker {
  const log =
    options.logger ??
    createLogger({ bindings: { component: "error-tracking" } });
  const target = parseSentryDsn(options.dsn ?? process.env.SENTRY_DSN);
  const environment =
    options.environment ?? process.env.APP_ENV ?? process.env.NODE_ENV;
  const release = options.release ?? process.env.APP_VERSION;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 2_000;

  if ((options.dsn ?? process.env.SENTRY_DSN) && !target) {
    log.warn("error_tracking.invalid_dsn", {
      message: "SENTRY_DSN inválido; eventos ficam apenas no log local.",
    });
  }

  async function send(payload: Record<string, unknown>): Promise<void> {
    if (!target || !fetchImpl) {
      return;
    }

    try {
      const response = await fetchImpl(target.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Sentry-Auth": target.auth,
        },
        body: JSON.stringify(payload),
        signal:
          typeof AbortSignal !== "undefined" &&
          typeof AbortSignal.timeout === "function"
            ? AbortSignal.timeout(timeoutMs)
            : undefined,
      });

      if (!response.ok) {
        log.warn("error_tracking.report_failed", {
          status: response.status,
        });
      }
    } catch (error) {
      log.warn("error_tracking.report_failed", {
        error: error instanceof Error ? error.name : "unknown",
      });
    }
  }

  async function capture(
    level: "error" | "warning",
    message: string,
    context: ErrorContext,
  ): Promise<void> {
    const safeContext = safeRecord(context);
    const safeMessage = sanitizeString(message);

    if (level === "error") {
      log.error(safeMessage, {
        ...safeContext,
        error: context.error,
      });
    } else {
      log.warn(safeMessage, safeContext);
    }

    if (!target) {
      return;
    }

    const errorValue = redact(context.error);
    const errorRecord =
      errorValue && typeof errorValue === "object"
        ? (errorValue as Record<string, unknown>)
        : null;

    const event: Record<string, unknown> = {
      event_id: newEventId(),
      timestamp: new Date().toISOString(),
      platform: "node",
      level,
      logger: "capcapacity",
      environment,
      ...(release ? { release } : {}),
      message: { formatted: safeMessage },
      tags: tagsFromContext(context),
      extra: safeContext,
    };

    if (errorRecord) {
      event.exception = {
        values: [
          {
            type:
              typeof errorRecord.name === "string" ? errorRecord.name : "Error",
            value:
              typeof errorRecord.message === "string"
                ? errorRecord.message
                : safeMessage,
          },
        ],
      };

      if (typeof errorRecord.stack === "string") {
        event.extra = {
          ...safeContext,
          stack: errorRecord.stack,
        };
      }
    }

    await send(event);
  }

  return {
    enabled: target !== null,
    captureException: (error, context = {}) =>
      capture("error", errorMessage(error), { ...context, error }),
    captureMessage: (message, context = {}) =>
      capture("warning", message, context),
  };
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "unhandled_error";
}

export const errorTracker = createErrorTracker();
