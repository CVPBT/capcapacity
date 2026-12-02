import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/server/db/client";
import { createOffer } from "@/server/modules/offers/service";

// Fluxo real de publicação de uma oferta de Armazenagem: categoria com as
// definições da slice 21, validação de atributos no servidor e persistência em
// `Offer`. Corre com `pnpm test:integration` (PostgreSQL).
const db = getPrisma();
const suffix = randomUUID().slice(0, 8);
const organizationIds: string[] = [];

let categoryId: string;

const armazenagemDefinitions = [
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
    isRequired: false,
    unit: "°C",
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
    isRequired: false,
    unit: "°C",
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
    group: "comercial",
    sortOrder: 80,
    offerLabel: "Disponibilidade",
    needLabel: "Prazo necessário",
    validationRules: {
      options: ["Imediata", "2 semanas", "1 mês", "Sob consulta"],
    },
  },
];

async function createOrganization(): Promise<string> {
  const id = randomUUID();

  await db.organization.create({
    data: {
      id,
      name: `Armazenagem ${suffix}-${organizationIds.length}`,
      slug: `armazenagem-${suffix}-${organizationIds.length}`,
    },
  });

  organizationIds.push(id);
  return id;
}

beforeAll(async () => {
  const category = await db.category.create({
    data: {
      name: "Armazenagem (teste de publicação)",
      slug: `armazenagem-publicacao-${suffix}`,
      description: "Categoria de teste da slice 21.",
      attributeDefinitions: { create: armazenagemDefinitions },
    },
  });

  categoryId = category.id;
});

afterAll(async () => {
  await db.organization.deleteMany({
    where: { id: { in: organizationIds } },
  });

  if (categoryId) {
    await db.category.deleteMany({ where: { id: categoryId } });
  }
});

describe("publicação de uma oferta de Armazenagem", () => {
  it("cria uma oferta ACTIVE com tipo, unidade, temperaturas e certificações", async () => {
    const organizationId = await createOrganization();

    const offer = await createOffer({
      db,
      organizationId,
      role: "owner",
      input: {
        categoryId,
        title: "Câmara frigorífica 800 m² em Braga",
        description: "Armazenagem refrigerada com picking e expedição.",
        status: "ACTIVE",
        attributes: {
          storageType: "Temperatura controlada",
          availableArea: 800,
          capacityUnit: "m²",
          temperatureControlled: true,
          temperatureMin: -18,
          temperatureMax: 4,
          certifications: ["ISO 9001", "HACCP"],
          availability: "Imediata",
        },
      },
    });

    expect(offer.status).toBe("ACTIVE");
    expect(offer.publishedAt).toBeInstanceOf(Date);
    expect(offer.publishedAt).not.toBeNull();
    expect(offer.attributes).toMatchObject({
      storageType: "Temperatura controlada",
      availableArea: 800,
      capacityUnit: "m²",
      temperatureControlled: true,
      temperatureMin: -18,
      temperatureMax: 4,
      certifications: ["ISO 9001", "HACCP"],
      availability: "Imediata",
    });
  });

  it("publica uma oferta em lugares de palete sem capacidade em m²", async () => {
    const organizationId = await createOrganization();

    const offer = await createOffer({
      db,
      organizationId,
      role: "owner",
      input: {
        categoryId,
        title: "Armazém de paletes em Lisboa",
        status: "ACTIVE",
        attributes: {
          storageType: "Paletes",
          availableArea: 1_200,
          capacityUnit: "lugares de palete",
          temperatureControlled: false,
          certifications: ["ISO 9001"],
        },
      },
    });

    expect(offer.status).toBe("ACTIVE");
    expect(offer.attributes).toMatchObject({
      storageType: "Paletes",
      availableArea: 1_200,
      capacityUnit: "lugares de palete",
      temperatureControlled: false,
    });
  });

  it("remove os valores de temperatura quando o campo está escondido", async () => {
    const organizationId = await createOrganization();

    const offer = await createOffer({
      db,
      organizationId,
      role: "owner",
      input: {
        categoryId,
        title: "Armazém seco em Aveiro",
        status: "ACTIVE",
        attributes: {
          storageType: "Armazém seco",
          availableArea: 2_000,
          capacityUnit: "m²",
          temperatureControlled: false,
          temperatureMin: -30,
          temperatureMax: 40,
        },
      },
    });

    const attributes = offer.attributes as Record<string, unknown>;

    expect(attributes).not.toHaveProperty("temperatureMin");
    expect(attributes).not.toHaveProperty("temperatureMax");
  });

  it("guarda rascunho sem publicar e sem exigir campos opcionais", async () => {
    const organizationId = await createOrganization();

    const offer = await createOffer({
      db,
      organizationId,
      role: "owner",
      input: {
        categoryId,
        title: "Armazém seco em rascunho",
        status: "DRAFT",
        attributes: {
          storageType: "Armazém seco",
          availableArea: 500,
        },
      },
    });

    expect(offer.status).toBe("DRAFT");
    expect(offer.publishedAt).toBeNull();
  });

  it("aceita dados antigos sem capacityUnit", async () => {
    const organizationId = await createOrganization();

    const offer = await createOffer({
      db,
      organizationId,
      role: "owner",
      input: {
        categoryId,
        title: "Armazém seco legado",
        status: "ACTIVE",
        attributes: {
          storageType: "Armazém seco",
          availableArea: 1_500,
          certifications: ["ISO 9001"],
        },
      },
    });

    expect(offer.status).toBe("ACTIVE");
    expect(offer.attributes).toMatchObject({
      storageType: "Armazém seco",
      availableArea: 1_500,
      certifications: ["ISO 9001"],
    });
    expect(offer.attributes).not.toHaveProperty("capacityUnit");
  });

  it("rejeita opções fora do catálogo da categoria", async () => {
    const organizationId = await createOrganization();

    await expect(
      createOffer({
        db,
        organizationId,
        role: "owner",
        input: {
          categoryId,
          title: "Armazém com tipo inválido",
          status: "ACTIVE",
          attributes: {
            storageType: "Silo",
            availableArea: 300,
          },
        },
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      createOffer({
        db,
        organizationId,
        role: "owner",
        input: {
          categoryId,
          title: "Armazém com unidade inválida",
          status: "ACTIVE",
          attributes: {
            storageType: "Armazém seco",
            availableArea: 300,
            capacityUnit: "hectares",
          },
        },
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
