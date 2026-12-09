import { createSmtpSender } from "./smtp";
import type {
  EmailConfig,
  EmailDeliveryResult,
  EmailMessage,
  EmailSenderDeps,
  SmtpSend,
} from "./types";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const DEFAULT_TIMEOUT_MS = 5_000;
const DEFAULT_MAX_ATTEMPTS = 2;
const RETRY_BACKOFF_MS = 250;

class EmailProviderError extends Error {
  readonly retryable: boolean;

  constructor(message: string, retryable: boolean) {
    super(message);
    this.name = "EmailProviderError";
    this.retryable = retryable;
  }
}

// Descrição segura para logs: nunca inclui corpo de resposta, tokens ou
// endereços. O nome do erro chega para diagnosticar timeouts e rede.
function describeError(error: unknown): string {
  if (error instanceof EmailProviderError) {
    return error.message;
  }

  if (error instanceof Error) {
    return error.name || "Error";
  }

  return "erro desconhecido";
}

function sanitizeForLog(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function isTransientStatus(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

async function postToResend(
  config: EmailConfig,
  message: EmailMessage,
  fetchImpl: NonNullable<EmailSenderDeps["fetchImpl"]>,
  timeoutMs: number,
): Promise<string | undefined> {
  if (!config.apiKey) {
    throw new EmailProviderError("EMAIL_API_KEY em falta", false);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new EmailProviderError(
        `HTTP ${response.status}`,
        isTransientStatus(response.status),
      );
    }

    const body = (await response.json().catch(() => null)) as {
      id?: unknown;
    } | null;

    return typeof body?.id === "string" ? body.id : undefined;
  } catch (error) {
    if (error instanceof EmailProviderError) {
      throw error;
    }

    // Timeout (AbortError), DNS, TLS ou falha de rede: transitória.
    throw new EmailProviderError("falha de rede ou timeout", true);
  } finally {
    clearTimeout(timer);
  }
}

async function deliverWithResend(
  config: EmailConfig,
  message: EmailMessage,
  deps: Required<Pick<EmailSenderDeps, "fetchImpl" | "sleep">>,
  timeoutMs: number,
  maxAttempts: number,
): Promise<string | undefined> {
  let lastError: EmailProviderError | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await postToResend(config, message, deps.fetchImpl, timeoutMs);
    } catch (error) {
      const providerError =
        error instanceof EmailProviderError
          ? error
          : new EmailProviderError("falha de rede", true);

      lastError = providerError;

      if (!providerError.retryable || attempt >= maxAttempts) {
        throw providerError;
      }

      // Uma única repetição com backoff: evita tempestades de retries.
      await deps.sleep(RETRY_BACKOFF_MS * 2 ** (attempt - 1));
    }
  }

  throw lastError ?? new EmailProviderError("falha desconhecida", false);
}

const TRANSIENT_SMTP_CODES = new Set([
  "ECONNECTION",
  "ECONNRESET",
  "EDNS",
  "ETIMEDOUT",
  "ESOCKET",
]);

function smtpErrorCode(error: unknown): string {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;

    if (typeof code === "string" && code.length > 0) {
      return code;
    }
  }

  if (error instanceof Error && error.name) {
    return error.name;
  }

  return "smtp-error";
}

async function deliverWithSmtp(
  message: EmailMessage,
  smtpSend: SmtpSend,
  sleep: NonNullable<EmailSenderDeps["sleep"]>,
  maxAttempts: number,
): Promise<string | undefined> {
  let lastError: EmailProviderError | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await smtpSend(message);
    } catch (error) {
      const code = smtpErrorCode(error);
      const providerError = new EmailProviderError(
        code,
        TRANSIENT_SMTP_CODES.has(code),
      );

      lastError = providerError;

      if (!providerError.retryable || attempt >= maxAttempts) {
        throw providerError;
      }

      await sleep(RETRY_BACKOFF_MS * 2 ** (attempt - 1));
    }
  }

  throw lastError ?? new EmailProviderError("falha desconhecida", false);
}

function deliverWithConsole(
  config: EmailConfig,
  message: EmailMessage,
  logger: EmailSenderDeps["logger"],
): void {
  if (config.nodeEnv === "production") {
    // Em produção não registamos o corpo: pode conter links com tokens.
    logger?.info(
      `[email] provider=console to=<redacted> subject="${sanitizeForLog(message.subject)}" (corpo omitido em produção)`,
    );
    return;
  }

  logger?.info(
    `\n[email] from=${config.from} to=${message.to} subject="${sanitizeForLog(message.subject)}"\n${message.text}\n`,
  );
}

export function createEmailSender(
  config: EmailConfig,
  deps: EmailSenderDeps = {},
): (message: EmailMessage) => Promise<EmailDeliveryResult> {
  const resolvedDeps = {
    fetchImpl:
      deps.fetchImpl ??
      ((input: string, init?: RequestInit) => fetch(input, init)),
    sleep:
      deps.sleep ??
      ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))),
  };
  const logger = deps.logger ?? console;
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxAttempts = config.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;

  return async function send(
    message: EmailMessage,
  ): Promise<EmailDeliveryResult> {
    try {
      if (config.provider === "console") {
        deliverWithConsole(config, message, logger);
        return { ok: true, provider: "console" };
      }

      const recipient =
        config.nodeEnv === "production" ? "<redacted>" : message.to;

      if (config.provider === "smtp") {
        const smtpSend = deps.smtpSend ?? createSmtpSender(config);
        const id = await deliverWithSmtp(
          message,
          smtpSend,
          resolvedDeps.sleep,
          maxAttempts,
        );

        logger.info(
          `[email] sent provider=smtp to=${recipient} subject="${sanitizeForLog(message.subject)}"${id ? ` id=${id}` : ""}`,
        );

        return { ok: true, provider: "smtp", ...(id ? { id } : {}) };
      }

      const id = await deliverWithResend(
        config,
        message,
        resolvedDeps,
        timeoutMs,
        maxAttempts,
      );

      logger.info(
        `[email] sent provider=resend to=${recipient} subject="${sanitizeForLog(message.subject)}"${id ? ` id=${id}` : ""}`,
      );

      return { ok: true, provider: "resend", ...(id ? { id } : {}) };
    } catch (error) {
      const safeError = describeError(error);

      logger.error(
        `[email] delivery failed provider=${config.provider}: ${safeError}`,
      );

      return { ok: false, provider: config.provider, error: safeError };
    }
  };
}
