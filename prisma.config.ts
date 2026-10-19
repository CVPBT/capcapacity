import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // O CLI do Prisma (migrações/introspeção) usa a ligação **direta**.
    // Em Supabase, `DIRECT_URL` aponta para a porta 5432 (direta ou session pooler).
    // Em Postgres local/direto, basta repetir a `DATABASE_URL`.
    // O fallback evita falhar em `prisma generate` (que não precisa de BD).
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
