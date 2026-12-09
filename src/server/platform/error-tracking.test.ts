import { describe, expect, it, vi } from "vitest";
import { createErrorTracker } from "./error-tracking";
import { createLogger } from "./logger";

function buildLogger() {
  const lines: Array<Record<string, unknown>> = [];
  const sink = vi.fn((line: string) => {
    lines.push(JSON.parse(line) as Record<string, unknown>);
  });

  return {
    logger: createLogger({ level: "debug", sink }),
    lines,
  };
}

const DSN = "https://public-key@o123.ingest.sentry.io/456";

describe("error tracking", () => {
  it("sem DSN fica no log local, sem chamar a rede", async () => {
    const fetchImpl = vi.fn();
    const { logger, lines } = buildLogger();
    const tracker = createErrorTracker({ logger, fetchImpl });

    await tracker.captureException(new Error("boom"), {
      requestId: "req-1",
      email: "ana@example.com",
    });

    expect(tracker.enabled).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(lines[0]).toMatchObject({
      level: "error",
      message: "boom",
      requestId: "req-1",
      email: "[REDACTED]",
      error: { name: "Error", message: "boom" },
    });
  });

  it("com SENTRY_DSN envia um evento sanitizado", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    const { logger } = buildLogger();
    const tracker = createErrorTracker({
      dsn: DSN,
      logger,
      fetchImpl,
      environment: "staging",
      release: "abc123",
    });

    await tracker.captureException(new Error("falha com ana@example.com"), {
      requestId: "req-2",
      routePath: "/pt/market",
      token: "super-secret",
      error: new Error("falha com ana@example.com"),
    });

    expect(tracker.enabled).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const [url, init] = fetchImpl.mock.calls[0] as [
      string,
      { headers: Record<string, string>; body: string },
    ];
    expect(url).toBe("https://o123.ingest.sentry.io/api/456/store/");
    expect(init.headers["X-Sentry-Auth"]).toContain("sentry_key=public-key");

    const body = JSON.parse(init.body) as {
      exception: { values: Array<{ type: string; value: string }> };
      extra: Record<string, unknown>;
      environment: string;
      release: string;
    };
    expect(body.environment).toBe("staging");
    expect(body.release).toBe("abc123");
    expect(body.exception.values[0]).toMatchObject({ type: "Error" });
    expect(JSON.stringify(body)).not.toContain("super-secret");
    expect(JSON.stringify(body)).not.toContain("ana@example.com");
  });

  it("falhas de rede não rebentam nem expõem o DSN", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("network down"));
    const { logger, lines } = buildLogger();
    const tracker = createErrorTracker({ dsn: DSN, logger, fetchImpl });

    await expect(
      tracker.captureException(new Error("boom")),
    ).resolves.toBeUndefined();

    const warning = lines.find(
      (line) => line.message === "error_tracking.report_failed",
    );
    expect(warning).toBeDefined();
    expect(JSON.stringify(warning)).not.toContain("public-key");
  });

  it("DSN inválido desativa o envio e avisa uma vez", async () => {
    const { logger, lines } = buildLogger();
    const tracker = createErrorTracker({
      dsn: "not-a-dsn",
      logger,
      fetchImpl: vi.fn(),
    });

    expect(tracker.enabled).toBe(false);
    expect(lines[0]).toMatchObject({ message: "error_tracking.invalid_dsn" });
  });

  it("captureMessage não exige uma exceção", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    const { logger } = buildLogger();
    const tracker = createErrorTracker({ dsn: DSN, logger, fetchImpl });

    await tracker.captureMessage("memória quase esgotada", {
      requestId: "req-3",
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const body = JSON.parse(
      (fetchImpl.mock.calls[0]?.[1] as { body: string }).body,
    ) as { level: string; message: { formatted: string } };
    expect(body.level).toBe("warning");
    expect(body.message.formatted).toBe("memória quase esgotada");
  });
});
