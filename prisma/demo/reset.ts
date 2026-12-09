import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";

/**
 * Reset do cenário de demonstração.
 *
 * A guarda é deliberada: este script apaga TODOS os dados de domínio,
 * utilizadores e categorias. Corre livremente contra a base local; contra a
 * Supabase exige `ALLOW_REMOTE_DEMO_RESET=yes` (o wrapper
 * `demo:reset:supabase` define isso depois de validar a URL).
 */
const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DIRECT_URL/DATABASE_URL não está definida.");
}

const isLocal = /(localhost|127\.0\.0\.1):5433/.test(connectionString);
const isSupabase = /supabase\.(co|com)/i.test(connectionString);
const allowRemote = process.env.ALLOW_REMOTE_DEMO_RESET === "yes";

if (!isLocal && !(isSupabase && allowRemote)) {
  throw new Error(
    "Reset demo bloqueado: usa a base local ou, para Supabase, o comando demo:reset:supabase.",
  );
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

async function main() {
  console.log(
    isLocal
      ? "A limpar dados de demonstração da base local…"
      : "A limpar dados de demonstração da Supabase…",
  );

  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "commission_invoices",
      "deal_events",
      "deal_milestones",
      "reviews",
      "opportunity_feedback",
      "deal_reports",
      "deals",
      "introductions",
      "matches",
      "offer_embeddings",
      "need_embeddings",
      "embedding_jobs",
      "moderation_actions",
      "offers",
      "needs",
      "organization_contracts",
      "member",
      "invitation",
      "company_profiles",
      "organization",
      "attribute_definitions",
      "categories",
      "session",
      "account",
      "verification",
      "user"
    CASCADE
  `);

  console.log("Base local limpa.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
