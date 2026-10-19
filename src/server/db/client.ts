import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Criação preguiçosa do cliente: evita falhar no build/import quando
// `DATABASE_URL` não está definida (ex.: `next build` sem base de dados).
function resolveConnectionString(): string {
  const fromEnv = process.env.DATABASE_URL;

  if (fromEnv) {
    return fromEnv;
  }

  // Em testes unitários permite carregar os módulos sem base de dados real
  // (os testes que não precisam de BD nunca executam queries).
  if (process.env.VITEST) {
    return "postgresql://test:test@127.0.0.1:5432/test";
  }

  throw new Error(
    "DATABASE_URL não está definida. Copia `.env.example` para `.env` e configura a ligação.",
  );
}

function createPrismaClient(): PrismaClient {
  // O adapter usa o driver `pg`. Para Supabase, usa a ligação com pooling
  // (porta 6543, `?pgbouncer=true&sslmode=require`).
  const adapter = new PrismaPg({ connectionString: resolveConnectionString() });

  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as {
  __capcapacityPrisma?: PrismaClient;
};

export function getPrisma(): PrismaClient {
  globalForPrisma.__capcapacityPrisma ??= createPrismaClient();
  return globalForPrisma.__capcapacityPrisma;
}
