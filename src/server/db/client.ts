import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Criação preguiçosa do cliente: evita falhar no build/import quando
// `DATABASE_URL` não está definida (ex.: `next build` sem base de dados).
function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL não está definida. Copia `.env.example` para `.env` e configura a ligação.",
    );
  }

  // O adapter usa o driver `pg`. Para Supabase, usa a ligação com pooling
  // (porta 6543, `?pgbouncer=true&sslmode=require`).
  const adapter = new PrismaPg({ connectionString });

  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as {
  __capcapacityPrisma?: PrismaClient;
};

export function getPrisma(): PrismaClient {
  globalForPrisma.__capcapacityPrisma ??= createPrismaClient();
  return globalForPrisma.__capcapacityPrisma;
}
