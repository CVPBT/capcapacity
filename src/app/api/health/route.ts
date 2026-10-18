import { NextResponse } from "next/server";

// Health check da aplicação. A verificação da ligação à base de dados
// é adicionada na Fase 2, quando o Prisma for configurado.
export function GET() {
  return NextResponse.json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
}
