import { afterAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/server/db/client";
import { runHealthChecks } from "@/server/platform/health";
import { databaseHealthReport } from "./readiness";

// Integração: o readiness real contra PostgreSQL. Os route handlers são
// exercitados no E2E (Playwright), que corre num pedido Next verdadeiro.
describe("verificação de saúde com base de dados", () => {
  afterAll(async () => {
    await getPrisma().$disconnect();
  });

  it("liveness não toca na base de dados", async () => {
    const report = await runHealthChecks({
      process: async () => {},
    });

    expect(report.status).toBe("ok");
    expect(report.checks).toEqual({ process: "ok" });
    expect(Number.isNaN(Date.parse(report.timestamp))).toBe(false);
  });

  it("readiness responde ok com a base de dados acessível", async () => {
    const report = await databaseHealthReport();

    expect(report.status).toBe("ok");
    expect(report.checks).toEqual({ database: "ok" });
    expect(report.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("o relatório não expõe mensagens, stacks ou internos", async () => {
    const report = await databaseHealthReport();
    const serialized = JSON.stringify(report);

    expect(report).not.toHaveProperty("message");
    expect(report).not.toHaveProperty("error");
    expect(serialized).not.toContain("stack");
    expect(serialized).not.toContain("prisma");
    expect(serialized).not.toContain("SELECT");
  });
});
