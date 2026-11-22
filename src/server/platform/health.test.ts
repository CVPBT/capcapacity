import { describe, expect, it } from "vitest";
import { healthStatusCode, runHealthChecks } from "./health";

describe("verificação de saúde", () => {
  it("devolve ok quando todos os checks passam", async () => {
    const report = await runHealthChecks({
      process: async () => {},
      database: async () => {},
    });

    expect(report.status).toBe("ok");
    expect(report.checks).toEqual({ process: "ok", database: "ok" });
    expect(Number.isNaN(Date.parse(report.timestamp))).toBe(false);
    expect(report.durationMs).toBeGreaterThanOrEqual(0);
    expect(healthStatusCode(report)).toBe(200);
  });

  it("devolve degraded sem expor o erro quando um check falha", async () => {
    const report = await runHealthChecks({
      database: async () => {
        throw new Error("password=super-secret host=db");
      },
    });

    expect(report.status).toBe("degraded");
    expect(report.checks).toEqual({ database: "error" });
    expect(JSON.stringify(report)).not.toContain("super-secret");
    expect(JSON.stringify(report)).not.toContain("password");
    expect(healthStatusCode(report)).toBe(503);
  });

  it("corta checks que excedem o timeout", async () => {
    const report = await runHealthChecks(
      {
        database: () => new Promise<void>(() => {}),
      },
      { timeoutMs: 20 },
    );

    expect(report.status).toBe("degraded");
    expect(report.checks).toEqual({ database: "error" });
  });

  it("corre os checks em paralelo, não em série", async () => {
    const started: string[] = [];
    const resolvers: Array<() => void> = [];

    const check = (name: string) => () =>
      new Promise<void>((resolve) => {
        started.push(name);
        resolvers.push(resolve);

        if (resolvers.length === 2) {
          for (const release of resolvers) release();
        }
      });

    const report = await runHealthChecks(
      { a: check("a"), b: check("b") },
      { timeoutMs: 200 },
    );

    expect(started).toEqual(expect.arrayContaining(["a", "b"]));
    expect(report.status).toBe("ok");
  });
});
