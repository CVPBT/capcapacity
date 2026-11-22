// Logger estruturado (JSON) para servidor.
//
// Regras:
// - uma linha JSON por evento (`level`, `time`, `message`, contexto);
// - `requestId` é incluído quando fornecido no contexto;
// - chaves sensíveis (contactos, tokens, segredos, credenciais) e valores com
//   emails/tokens são redigidos antes de escrever;
// - nunca recebe objetos do Prisma/HTTP sem sanitização.

export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogContext = Record<string, unknown>;

type LogSink = (line: string, level: LogLevel) => void;

export type LoggerOptions = {
  level?: LogLevel | "silent";
  sink?: LogSink;
  bindings?: LogContext;
};

type LoggableError = {
  name: string;
  message: string;
  code?: string;
  digest?: string;
  stack?: string;
  cause?: unknown;
};

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const REDACTED = "[REDACTED]";
const MAX_DEPTH = 6;

// Chaves comparadas sem separadores e em minúsculas (`contact_email`,
// `contactEmail` e `contact-email` dão o mesmo resultado).
const SENSITIVE_KEYS = new Set([
  "accesstoken",
  "apikey",
  "authorization",
  "cardnumber",
  "contactemail",
  "contactname",
  "contactphone",
  "cookie",
  "creditcard",
  "cvv",
  "databaseurl",
  "directurl",
  "dsn",
  "email",
  "iban",
  "nif",
  "password",
  "passwd",
  "phone",
  "refreshtoken",
  "secret",
  "sessiontoken",
  "setcookie",
  "token",
]);

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function sanitizeString(value: string): string {
  return value
    .replace(/(postgres(?:ql)?:\/\/[^:\s/@]+:)[^@\s/]+@/gi, "$1[REDACTED]@")
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, "$1 [REDACTED]")
    .replace(
      /([?&](?:token|access_token|refresh_token|api_key|key|secret)=)[^&\s]+/gi,
      "$1[REDACTED]",
    )
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]");
}

function toLoggableError(error: Error, depth: number): LoggableError {
  const candidate = error as Error & {
    code?: unknown;
    digest?: unknown;
    cause?: unknown;
  };

  return {
    name: error.name,
    message: sanitizeString(error.message),
    ...(typeof candidate.code === "string" ? { code: candidate.code } : {}),
    ...(typeof candidate.digest === "string"
      ? { digest: candidate.digest }
      : {}),
    ...(error.stack ? { stack: sanitizeString(error.stack) } : {}),
    ...(candidate.cause !== undefined && depth < MAX_DEPTH
      ? { cause: redact(candidate.cause, depth + 1) }
      : {}),
  };
}

function redactRecord(
  value: Record<string, unknown>,
  depth: number,
  seen: WeakSet<object>,
): Record<string, unknown> {
  const output: Record<string, unknown> = {};

  for (const [key, entry] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(normalizeKey(key))) {
      output[key] = REDACTED;
      continue;
    }

    output[key] = redact(entry, depth + 1, seen);
  }

  return output;
}

// Converte qualquer valor num valor seguro para JSON, redigindo chaves e
// padrões sensíveis. Exportado para o error tracking reutilizar a mesma regra.
export function redact(
  value: unknown,
  depth = 0,
  seen: WeakSet<object> = new WeakSet(),
): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === "string") {
    return sanitizeString(value);
  }

  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return typeof value === "bigint" ? value.toString() : value;
  }

  if (typeof value === "function" || typeof value === "symbol") {
    return String(value);
  }

  if (depth >= MAX_DEPTH) {
    return "[MaxDepth]";
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value instanceof Error) {
    return toLoggableError(value, depth);
  }

  if (typeof value === "object") {
    if (seen.has(value)) {
      return "[Circular]";
    }

    seen.add(value);

    if (Array.isArray(value)) {
      return value.map((entry) => redact(entry, depth + 1, seen));
    }

    if (value instanceof Map) {
      return redactRecord(Object.fromEntries(value), depth, seen);
    }

    if (value instanceof Set) {
      return Array.from(value).map((entry) => redact(entry, depth + 1, seen));
    }

    return redactRecord(value as Record<string, unknown>, depth, seen);
  }

  return String(value);
}

function resolveLevel(level: string | undefined): LogLevel | "silent" {
  if (!level) {
    return "info";
  }

  const normalized = level.toLowerCase();

  if (normalized === "silent") {
    return "silent";
  }

  return normalized in LEVEL_PRIORITY ? (normalized as LogLevel) : "info";
}

function defaultSink(line: string, level: LogLevel): void {
  if (level === "warn" || level === "error") {
    console.error(line);
    return;
  }

  console.log(line);
}

export type Logger = {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext): void;
  child(bindings: LogContext): Logger;
};

export function createLogger(options: LoggerOptions = {}): Logger {
  const level = resolveLevel(options.level ?? process.env.LOG_LEVEL);
  const sink = options.sink ?? defaultSink;
  const bindings = options.bindings ?? {};

  function write(
    entryLevel: LogLevel,
    message: string,
    context?: LogContext,
  ): void {
    if (
      level === "silent" ||
      LEVEL_PRIORITY[entryLevel] < LEVEL_PRIORITY[level]
    ) {
      return;
    }

    const payload = {
      ...(redactRecord(bindings, 0, new WeakSet()) as LogContext),
      ...(redactRecord(context ?? {}, 0, new WeakSet()) as LogContext),
      level: entryLevel,
      time: new Date().toISOString(),
      message: sanitizeString(message),
    };

    try {
      sink(JSON.stringify(payload), entryLevel);
    } catch {
      // O logger nunca pode derrubar o pedido.
      sink(
        JSON.stringify({
          level: "error",
          time: new Date().toISOString(),
          message: "logger.serialization_failed",
        }),
        "error",
      );
    }
  }

  return {
    debug: (message, context) => write("debug", message, context),
    info: (message, context) => write("info", message, context),
    warn: (message, context) => write("warn", message, context),
    error: (message, context) => write("error", message, context),
    child: (extra) =>
      createLogger({
        level,
        sink,
        bindings: { ...bindings, ...extra },
      }),
  };
}

export const logger = createLogger();
