import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

// Seed: catálogo inicial (categorias + definições de atributos).
// Executar com `pnpm db:seed` (ou `prisma db seed`).

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL não está definida.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const catalog = [
  {
    name: "Produção CNC",
    slug: "producao-cnc",
    description: "Fresagem e torneamento CNC para lotes pequenos e médios.",
    attributes: [
      {
        name: "Tipo de produção",
        key: "productionType",
        dataType: "STRING" as const,
        isRequired: true,
        isFilterable: true,
      },
      {
        name: "Materiais",
        key: "materials",
        dataType: "ARRAY" as const,
        isRequired: true,
        isFilterable: true,
      },
      {
        name: "Capacidade mensal",
        key: "monthlyCapacity",
        dataType: "INTEGER" as const,
        unit: "unidades/mês",
        isRequired: true,
        isFilterable: true,
      },
      {
        name: "Certificações",
        key: "certifications",
        dataType: "ARRAY" as const,
        isRequired: false,
        isFilterable: true,
      },
      {
        name: "Quantidade mínima de encomenda",
        key: "minimumOrderQuantity",
        dataType: "INTEGER" as const,
        unit: "unidades",
        isRequired: false,
        isFilterable: true,
      },
    ],
  },
  {
    name: "Armazenagem",
    slug: "armazenagem",
    description:
      "Espaço de armazém disponível (paletes, temperatura controlada).",
    attributes: [
      {
        name: "Área disponível",
        key: "availableArea",
        dataType: "NUMBER" as const,
        unit: "m²",
        isRequired: true,
        isFilterable: true,
      },
      {
        name: "Tipo de armazenagem",
        key: "storageType",
        dataType: "STRING" as const,
        isRequired: true,
        isFilterable: true,
      },
      {
        name: "Temperatura controlada",
        key: "temperatureControlled",
        dataType: "BOOLEAN" as const,
        isRequired: false,
        isFilterable: true,
      },
    ],
  },
  {
    name: "Equipamento",
    slug: "equipamento",
    description: "Equipamento industrial disponível para aluguer.",
    attributes: [
      {
        name: "Tipo de equipamento",
        key: "equipmentType",
        dataType: "STRING" as const,
        isRequired: true,
        isFilterable: true,
      },
      {
        name: "Disponibilidade",
        key: "availability",
        dataType: "STRING" as const,
        isRequired: false,
        isFilterable: true,
      },
    ],
  },
];

async function main() {
  for (const category of catalog) {
    const { attributes, ...data } = category;

    const created = await prisma.category.upsert({
      where: { slug: data.slug },
      update: { name: data.name, description: data.description },
      create: data,
    });

    for (const attribute of attributes) {
      await prisma.attributeDefinition.upsert({
        where: {
          categoryId_key: { categoryId: created.id, key: attribute.key },
        },
        update: attribute,
        create: { ...attribute, categoryId: created.id },
      });
    }

    console.log(
      `Categoria "${data.name}" pronta (${attributes.length} atributos).`,
    );
  }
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
