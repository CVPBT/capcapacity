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
        name: "Tipo de armazenagem",
        key: "storageType",
        dataType: "STRING" as const,
        isRequired: true,
        isFilterable: true,
        group: "essencial",
        sortOrder: 10,
        offerLabel: "Tipo de armazenagem",
        needLabel: "Tipo de armazenagem",
        validationRules: {
          options: [
            "Armazém seco",
            "Temperatura controlada",
            "Paletes",
            "Contentores",
            "Outdoor",
          ],
        },
      },
      {
        name: "Capacidade",
        key: "availableArea",
        dataType: "NUMBER" as const,
        unit: null,
        isRequired: true,
        isFilterable: true,
        group: "capacidade",
        sortOrder: 20,
        offerLabel: "Capacidade disponível",
        needLabel: "Capacidade necessária",
        helpText: "Indica o número e escolhe a unidade ao lado.",
      },
      {
        name: "Unidade de capacidade",
        key: "capacityUnit",
        dataType: "STRING" as const,
        isRequired: false,
        isFilterable: false,
        group: "capacidade",
        sortOrder: 30,
        offerLabel: "Unidade de capacidade",
        needLabel: "Unidade de capacidade",
        placeholder: "m²",
        helpText: "Usa ‘lugares de palete’ quando o tipo for Paletes.",
        validationRules: { options: ["m²", "lugares de palete"] },
      },
      {
        name: "Temperatura controlada",
        key: "temperatureControlled",
        dataType: "BOOLEAN" as const,
        isRequired: false,
        isFilterable: true,
        group: "condicoes",
        sortOrder: 40,
        offerLabel: "Temperatura controlada",
        needLabel: "Temperatura controlada",
      },
      {
        name: "Temperatura mínima",
        key: "temperatureMin",
        dataType: "NUMBER" as const,
        unit: "°C",
        isRequired: false,
        isFilterable: false,
        group: "condicoes",
        sortOrder: 50,
        showWhen: { key: "temperatureControlled", equals: true },
        offerLabel: "Temperatura mínima suportada",
        needLabel: "Temperatura mínima exigida",
      },
      {
        name: "Temperatura máxima",
        key: "temperatureMax",
        dataType: "NUMBER" as const,
        unit: "°C",
        isRequired: false,
        isFilterable: false,
        group: "condicoes",
        sortOrder: 60,
        showWhen: { key: "temperatureControlled", equals: true },
        offerLabel: "Temperatura máxima suportada",
        needLabel: "Temperatura máxima exigida",
      },
      {
        name: "Certificações",
        key: "certifications",
        dataType: "ARRAY" as const,
        isRequired: false,
        isFilterable: true,
        group: "condicoes",
        sortOrder: 70,
        offerLabel: "Certificações",
        needLabel: "Certificações exigidas",
        validationRules: {
          options: ["ISO 9001", "ISO 22000", "HACCP", "GDP", "IFS", "BRCGS"],
        },
      },
      {
        name: "Disponibilidade",
        key: "availability",
        dataType: "STRING" as const,
        isRequired: false,
        isFilterable: true,
        group: "comercial",
        sortOrder: 80,
        offerLabel: "Disponibilidade",
        needLabel: "Prazo necessário",
        validationRules: {
          options: ["Imediata", "2 semanas", "1 mês", "Sob consulta"],
        },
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
