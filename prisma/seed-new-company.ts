import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  NEW_COMPANY_ACCOUNT,
  seedNewCompanyAccount,
} from "./new-company-account";

// Recria apenas a conta "acabou de criar conta", sem tocar no resto da base.
// Executar com: pnpm db:seed:new-company

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL não está definida.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

async function main() {
  await seedNewCompanyAccount(prisma);

  console.log(
    `Conta criada: ${NEW_COMPANY_ACCOUNT.companyName} (sem contrato aceite).`,
  );
  console.log(
    `Entrar com ${NEW_COMPANY_ACCOUNT.email} / ${NEW_COMPANY_ACCOUNT.password}`,
  );
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
