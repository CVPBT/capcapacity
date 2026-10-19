import { NextResponse } from "next/server";
import { getPrisma } from "@/server/db/client";

// Health check da aplicação e da ligação à base de dados.
export async function GET() {
  const startedAt = Date.now();

  try {
    await getPrisma().$queryRaw`SELECT 1`;

    return NextResponse.json({
      status: "ok",
      database: "ok",
      timestamp: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
    });
  } catch (error) {
    // Não expor detalhes internos em produção.
    if (process.env.NODE_ENV !== "production") {
      console.error("[health] falha na ligação à base de dados:", error);
    }

    return NextResponse.json(
      {
        status: "degraded",
        database: "error",
        message: "Não foi possível ligar à base de dados.",
        timestamp: new Date().toISOString(),
        durationMs: Date.now() - startedAt,
      },
      { status: 503 },
    );
  }
}
