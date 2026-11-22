import { connection, NextResponse } from "next/server";
import { logger } from "@/server/platform/logger";
import { databaseHealthReport } from "./readiness";

// Health check completo (readiness): 200 apenas com a base de dados acessível.
// O contrato é estável para o Playwright, Docker e monitorização.

export async function GET() {
  // Exclui o health check do prerender (cacheComponents): corre por pedido.
  await connection();

  const report = await databaseHealthReport();

  if (report.status !== "ok") {
    logger.warn("health.readiness_failed", {
      durationMs: report.durationMs,
      checks: report.checks,
    });
  }

  return NextResponse.json(report, {
    status: report.status === "ok" ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
