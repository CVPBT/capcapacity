import { describe, expect, it, vi } from "vitest";
import { createLogger, redact, sanitizeString } from "./logger";

function captureLines(
  options: { level?: "debug" | "info" | "warn" | "error" } = {},
) {
  const lines: Array<Record<string, unknown>> = [];
  const sink = vi.fn((line: string) => {
    lines.push(JSON.parse(line) as Record<string, unknown>);
  });

  return {
    logger: createLogger({ level: options.level ?? "debug", sink }),
    lines,
    sink,
  };
}

describe("logger estruturado", () => {
  it("escreve uma linha JSON com nível, timestamp, mensagem e contexto", () => {
    const { logger, lines } = captureLines();

    logger.info("listing.created", {
      requestId: "req-123",
      listingId: "listing-1",
      durationMs: 12,
    });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      level: "info",
      message: "listing.created",
      requestId: "req-123",
      listingId: "listing-1",
      durationMs: 12,
    });
    expect(typeof lines[0]?.time).toBe("string");
    expect(Number.isNaN(Date.parse(String(lines[0]?.time)))).toBe(false);
  });

  it("redige chaves sensíveis, incluindo objetos aninhados e arrays", () => {
    const { logger, lines } = captureLines();

    logger.info("contact.unlocked", {
      contactEmail: "ana@example.com",
      contactPhone: "912345678",
      nested: {
        password: "super-secret",
        tokens: [{ accessToken: "abc" }, { refresh_token: "def" }],
      },
      authorization: "Bearer top-secret",
    });

    const output = lines[0];

    expect(JSON.stringify(output)).not.toContain("ana@example.com");
    expect(JSON.stringify(output)).not.toContain("912345678");
    expect(JSON.stringify(output)).not.toContain("super-secret");
    expect(JSON.stringify(output)).not.toContain("top-secret");
    expect(output).toMatchObject({
      contactEmail: "[REDACTED]",
      contactPhone: "[REDACTED]",
      nested: {
        password: "[REDACTED]",
        tokens: [
          { accessToken: "[REDACTED]" },
          { refresh_token: "[REDACTED]" },
        ],
      },
      authorization: "[REDACTED]",
    });
  });

  it("sanitiza emails, tokens e credenciais dentro de strings", () => {
    expect(sanitizeString("contacto: ana@example.com")).toBe(
      "contacto: [REDACTED_EMAIL]",
    );
    expect(sanitizeString("Authorization: Bearer abc.def.ghi")).toBe(
      "Authorization: Bearer [REDACTED]",
    );
    expect(
      sanitizeString("postgresql://user:password@db.example.com:5432/app"),
    ).toBe("postgresql://user:[REDACTED]@db.example.com:5432/app");
    expect(sanitizeString("https://app.test/cb?token=abc123&state=ok")).toBe(
      "https://app.test/cb?token=[REDACTED]&state=ok",
    );
  });

  it("serializa erros sem perder o tipo e a mensagem", () => {
    const { logger, lines } = captureLines();
    const error = new Error("falha ao contactar ana@example.com");
    Object.assign(error, { code: "DB_DOWN" });

    logger.error("request.failed", { error, requestId: "req-1" });

    expect(lines[0]).toMatchObject({
      level: "error",
      message: "request.failed",
      requestId: "req-1",
      error: {
        name: "Error",
        message: "falha ao contactar [REDACTED_EMAIL]",
        code: "DB_DOWN",
      },
    });
    expect(String((lines[0]?.error as { stack?: string }).stack)).toContain(
      "Error",
    );
  });

  it("respeita o nível mínimo", () => {
    const { logger, sink } = captureLines({ level: "warn" });

    logger.debug("debug");
    logger.info("info");
    logger.warn("warn");
    logger.error("error");

    expect(sink).toHaveBeenCalledTimes(2);
  });

  it("herda bindings do child sem os perder", () => {
    const { logger, lines } = captureLines();
    const child = logger.child({ requestId: "req-9", userId: "user-1" });

    child.info("listing.created", { listingId: "listing-1" });

    expect(lines[0]).toMatchObject({
      requestId: "req-9",
      userId: "user-1",
      listingId: "listing-1",
    });
  });

  it("não rebenta com referências circulares", () => {
    const { logger, lines } = captureLines();
    const circular: Record<string, unknown> = { name: "x" };
    circular.self = circular;

    expect(() => logger.info("circular", { circular })).not.toThrow();
    expect(JSON.stringify(lines[0])).toContain("[Circular]");
  });

  it("redact não muta o objeto original", () => {
    const input = { email: "ana@example.com", nested: { token: "abc" } };

    redact(input);

    expect(input).toEqual({
      email: "ana@example.com",
      nested: { token: "abc" },
    });
  });
});
