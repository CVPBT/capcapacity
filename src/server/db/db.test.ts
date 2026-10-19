import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { getPrisma } from "./client";

// Teste de integração: corre só com `DATABASE_URL` definida (local/direto/Supabase).
// Em CI sem base de dados, é ignorado.
const describeIfDb = process.env.DATABASE_URL ? describe : describe.skip;

describeIfDb("catálogo na base de dados", () => {
  afterAll(async () => {
    await getPrisma().$disconnect();
  });

  it("tem as categorias do seed com atributos", async () => {
    const prisma = getPrisma();

    const categories = await prisma.category.findMany({
      include: { attributeDefinitions: true },
      orderBy: { slug: "asc" },
    });

    expect(categories.length).toBeGreaterThan(0);

    const cnc = categories.find((category) => category.slug === "producao-cnc");
    expect(cnc).toBeDefined();
    expect(cnc?.attributeDefinitions.length).toBeGreaterThan(0);
  });

  it("garante o isolamento por organização (chave estrangeira obrigatória)", async () => {
    const prisma = getPrisma();

    const category = await prisma.category.findFirst();
    if (!category) {
      throw new Error("Sem categorias no seed — corre `pnpm db:seed`.");
    }

    // Uma oferta sem organização válida deve falhar.
    await expect(
      prisma.offer.create({
        data: {
          organizationId: "00000000-0000-0000-0000-000000000000",
          categoryId: category.id,
          title: "Oferta inválida",
          attributes: {},
        },
      }),
    ).rejects.toThrow();
  });
});
