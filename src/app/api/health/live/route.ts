import { connection, NextResponse } from "next/server";
import { runHealthChecks } from "@/server/platform/health";

// Liveness: só confirma que o processo responde. Não toca na base de dados
// para que uma indisponibilidade de BD não provoque reinícios do contentor.

export async function GET() {
  // Exclui o health check do prerender (cacheComponents): corre por pedido.
  await connection();

  const report = await runHealthChecks({
    process: async () => {},
  });

  return NextResponse.json(report, {
    status: report.status === "ok" ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
