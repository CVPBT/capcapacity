import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/server/db/client";
import { createNeed, updateNeed } from "@/server/modules/needs/service";
import {
  archiveOffer,
  createOffer,
  updateOffer,
} from "@/server/modules/offers/service";
import { searchListings } from "@/server/modules/search/service";
import type {
  SearchCategoryFacet,
  SearchFacets,
  SearchFacetValue,
  SearchListingsPage,
} from "@/server/modules/search/types";

const db = getPrisma();
const suffix = randomUUID().slice(0, 8);
const organizationIds: string[] = [];
const categoryIds: string[] = [];

let categoryId: string;
let otherCategoryId: string;
let publishedCategoryId: string;
let regionA: string;
let regionB: string;

const ids: Record<string, string> = {};

type ListingStatus = "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

async function createOrganization(args: {
  name: string;
  city?: string;
  region?: string;
  certifications?: string[];
}): Promise<string> {
  const id = randomUUID();

  await db.organization.create({
    data: {
      id,
      name: args.name,
      slug: `filters-${suffix}-${organizationIds.length}`,
      metadata: args.certifications
        ? JSON.stringify({ certifications: args.certifications })
        : undefined,
      ...(args.city || args.region
        ? { profile: { create: { city: args.city, region: args.region } } }
        : {}),
    },
  });

  organizationIds.push(id);
  return id;
}

async function createCategory(name: string): Promise<string> {
  const category = await db.category.create({
    data: {
      name,
      slug: `filters-${name.toLowerCase().replace(/\s+/g, "-")}-${suffix}`,
      attributeDefinitions: {
        create: [
          {
            name: "Tipo",
            key: "productionType",
            dataType: "STRING",
            isFilterable: true,
          },
          {
            name: "Materiais",
            key: "materials",
            dataType: "ARRAY",
            isFilterable: true,
          },
          {
            name: "Capacidade",
            key: "monthlyCapacity",
            dataType: "INTEGER",
            isFilterable: true,
          },
          {
            name: "Disponibilidade",
            key: "availability",
            dataType: "STRING",
            isFilterable: true,
          },
          {
            name: "Temperatura controlada",
            key: "temperatureControlled",
            dataType: "BOOLEAN",
            isFilterable: true,
          },
        ],
      },
    },
  });

  categoryIds.push(category.id);
  return category.id;
}

async function createOfferFixture(args: {
  key: string;
  organizationId: string;
  categoryId?: string;
  title: string;
  description?: string;
  attributes: Record<string, unknown>;
  status?: ListingStatus;
  publishedAt?: Date | null;
  createdAt?: Date;
}): Promise<string> {
  const status = args.status ?? "ACTIVE";
  const offer = await db.offer.create({
    data: {
      organizationId: args.organizationId,
      categoryId: args.categoryId ?? categoryId,
      title: args.title,
      description: args.description,
      attributes: args.attributes as Prisma.InputJsonValue,
      status,
      createdAt: args.createdAt ?? new Date(),
      publishedAt:
        args.publishedAt === undefined
          ? status === "ACTIVE"
            ? new Date()
            : null
          : args.publishedAt,
    },
  });

  ids[args.key] = offer.id;
  return offer.id;
}

function facetValues(
  facets: SearchFacets,
  key: keyof SearchFacets,
): Record<string, number> {
  if (key === "categories") {
    return Object.fromEntries(
      (facets.categories as SearchCategoryFacet[]).map((entry) => [
        entry.id,
        entry.count,
      ]),
    );
  }

  return Object.fromEntries(
    (facets[key] as SearchFacetValue[]).map((entry) => [
      entry.value,
      entry.count,
    ]),
  );
}

function titles(page: SearchListingsPage): string[] {
  return page.items.map((item) => item.title);
}

beforeAll(async () => {
  regionA = "PT-03";
  regionB = "PT-13";

  categoryId = await createCategory("Filtros principais");
  otherCategoryId = await createCategory("Filtros alternativa");
  publishedCategoryId = await createCategory("Filtros publicação");

  const orgA = await createOrganization({
    name: "Filtros Empresa A",
    city: "Braga",
    region: regionA,
    certifications: ["ISO 9001", "AS9100"],
  });
  const orgB = await createOrganization({
    name: "Filtros Empresa B",
    city: "Porto",
    region: regionB,
    certifications: ["ISO 9001"],
  });
  const orgC = await createOrganization({ name: "Filtros Empresa C" });
  const orgD = await createOrganization({
    name: "Filtros Empresa D",
    certifications: ["ISO 9001"],
  });
  const orgE = await createOrganization({ name: "Filtros Empresa E" });
  const orgF = await createOrganization({ name: "Filtros Empresa F" });

  ids.orgA = orgA;
  ids.orgB = orgB;
  ids.orgC = orgC;
  ids.orgD = orgD;
  ids.orgE = orgE;
  ids.orgF = orgF;

  await createOfferFixture({
    key: "fresagem",
    organizationId: orgA,
    title: "Fresagem CNC de precisão",
    description: "Fresagem para peças metálicas.",
    attributes: {
      productionType: "Fresagem",
      materials: ["Alumínio", "Aço"],
      monthlyCapacity: 1000,
      availability: "Imediata",
      temperatureControlled: false,
    },
    publishedAt: daysAgo(1),
  });
  await createOfferFixture({
    key: "torneamento",
    organizationId: orgA,
    title: "Torneamento CNC de eixos",
    attributes: {
      productionType: "Torneamento",
      materials: ["Aço"],
      monthlyCapacity: 500,
      availability: "2 semanas",
    },
    publishedAt: daysAgo(10),
  });
  await createOfferFixture({
    key: "armazemFrio",
    organizationId: orgB,
    title: "Câmara frigorífica 800 m²",
    attributes: {
      storageType: "Temperatura controlada",
      availableArea: 800,
      availability: "Imediata",
      temperatureControlled: true,
    },
    publishedAt: daysAgo(2),
  });
  await createOfferFixture({
    key: "armazemSeco",
    organizationId: orgB,
    title: "Armazém seco 2000 m²",
    attributes: {
      storageType: "Armazém seco",
      availableArea: 2000,
      temperatureControlled: false,
    },
    publishedAt: daysAgo(3),
  });
  await createOfferFixture({
    key: "empilhador",
    organizationId: orgA,
    title: "Empilhador eléctrico para aluguer",
    attributes: {
      equipmentType: "Empilhador eléctrico",
      availability: "Imediata",
    },
    publishedAt: daysAgo(4),
  });

  await createOfferFixture({
    key: "draft",
    organizationId: orgA,
    title: "Fresagem secreta em rascunho",
    attributes: {
      productionType: "Fresagem",
      materials: ["Ouro"],
    },
    status: "DRAFT",
  });
  await createOfferFixture({
    key: "paused",
    organizationId: orgA,
    title: "Fresagem secreta pausada",
    attributes: {
      productionType: "Fresagem",
      materials: ["Ouro"],
    },
    status: "PAUSED",
    publishedAt: daysAgo(5),
  });
  await createOfferFixture({
    key: "archived",
    organizationId: orgA,
    title: "Fresagem secreta arquivada",
    attributes: {
      productionType: "Fresagem",
      materials: ["Ouro"],
    },
    status: "ARCHIVED",
    publishedAt: daysAgo(6),
  });
  await createOfferFixture({
    key: "otherCategory",
    organizationId: orgA,
    categoryId: otherCategoryId,
    title: "Fresagem noutra categoria",
    attributes: {
      productionType: "Fresagem",
      materials: ["Alumínio"],
      monthlyCapacity: 3000,
      availability: "1 mês",
    },
    publishedAt: daysAgo(7),
  });

  // `recentPublished` foi criada há 30 dias mas publicada agora; `oldPublished`
  // foi criada agora mas publicada há 20 dias. O sort "recent" tem de usar
  // `publishedAt`, não `createdAt`.
  await createOfferFixture({
    key: "recentPublished",
    organizationId: orgC,
    categoryId: publishedCategoryId,
    title: "Publicada agora, criada há 30 dias",
    attributes: { productionType: "Fresagem" },
    publishedAt: new Date(Date.now() - 60 * 60 * 1000),
    createdAt: daysAgo(30),
  });
  await createOfferFixture({
    key: "oldPublished",
    organizationId: orgC,
    categoryId: publishedCategoryId,
    title: "Criada agora, publicada há 20 dias",
    attributes: { productionType: "Fresagem" },
    publishedAt: daysAgo(20),
    createdAt: new Date(),
  });
});

afterAll(async () => {
  await db.organization.deleteMany({ where: { id: { in: organizationIds } } });
  await db.category.deleteMany({ where: { id: { in: categoryIds } } });
});

describe("filtros server-side", () => {
  it("filtra por região, tipo, material, capacidade, certificações, temperatura e disponibilidade", async () => {
    const region = await searchListings({
      db,
      input: { kind: "offer", categoryId, region: regionA, limit: 50 },
    });
    expect(region.total).toBe(3);

    const type = await searchListings({
      db,
      input: { kind: "offer", categoryId, type: "Fresagem", limit: 50 },
    });
    expect(titles(type)).toEqual(["Fresagem CNC de precisão"]);

    const material = await searchListings({
      db,
      input: { kind: "offer", categoryId, material: "Aço", limit: 50 },
    });
    expect(material.total).toBe(2);
    expect(new Set(titles(material))).toEqual(
      new Set(["Fresagem CNC de precisão", "Torneamento CNC de eixos"]),
    );

    const capacity = await searchListings({
      db,
      input: { kind: "offer", categoryId, minCapacity: 700, limit: 50 },
    });
    expect(capacity.total).toBe(3);
    expect(new Set(titles(capacity))).toEqual(
      new Set([
        "Fresagem CNC de precisão",
        "Câmara frigorífica 800 m²",
        "Armazém seco 2000 m²",
      ]),
    );

    const anyCertification = await searchListings({
      db,
      input: {
        kind: "offer",
        categoryId,
        limit: 50,
      },
    });
    expect(anyCertification.total).toBe(5);

    const singleCertification = await searchListings({
      db,
      input: {
        kind: "offer",
        categoryId,
        certifications: ["AS9100"],
        limit: 50,
      },
    });
    expect(new Set(titles(singleCertification))).toEqual(
      new Set([
        "Fresagem CNC de precisão",
        "Torneamento CNC de eixos",
        "Empilhador eléctrico para aluguer",
      ]),
    );

    const temperature = await searchListings({
      db,
      input: { kind: "offer", categoryId, temperature: true, limit: 50 },
    });
    expect(titles(temperature)).toEqual(["Câmara frigorífica 800 m²"]);

    const availability = await searchListings({
      db,
      input: {
        kind: "offer",
        categoryId,
        availability: "Imediata",
        limit: 50,
      },
    });
    expect(availability.total).toBe(3);
  });

  it("esconde as publicações da própria empresa no mercado", async () => {
    const page = await searchListings({
      db,
      input: { kind: "offer", categoryId, limit: 50 },
      viewerOrganizationId: ids.orgA,
    });

    // A orgA tem três ofertas ativas na categoria; só ficam as duas da orgB.
    expect(page.total).toBe(2);
    expect(new Set(titles(page))).toEqual(
      new Set(["Câmara frigorífica 800 m²", "Armazém seco 2000 m²"]),
    );
    expect(facetValues(page.facets, "regions")).toEqual({
      [regionB]: 2,
    });
    expect(facetValues(page.facets, "materials")).toEqual({});
    expect(facetValues(page.facets, "certifications")).toEqual({
      "ISO 9001": 2,
    });
  });

  it("combina filtros e pesquisa textual no servidor", async () => {
    const page = await searchListings({
      db,
      input: {
        kind: "offer",
        categoryId,
        q: "fresagem",
        type: "Fresagem",
        region: regionA,
        limit: 50,
      },
    });

    expect(titles(page)).toEqual(["Fresagem CNC de precisão"]);
    expect(page.total).toBe(1);
  });

  it("combina pesquisa textual com o sort de capacidade", async () => {
    const page = await searchListings({
      db,
      input: {
        kind: "offer",
        categoryId,
        q: "fresagem precisão",
        sort: "capacity",
        limit: 50,
      },
    });

    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items[0]?.title).toBe("Fresagem CNC de precisão");
    expect(page.total).toBe(1);
  });

  it("ignora filtros sem correspondência sem rebentar", async () => {
    const page = await searchListings({
      db,
      input: {
        kind: "offer",
        categoryId,
        type: "Tipo inexistente",
        material: "Material inexistente",
        certifications: ["Certificação inexistente"],
        availability: "Nunca",
        minCapacity: 10_000_000,
        limit: 50,
      },
    });

    expect(page.items).toHaveLength(0);
    expect(page.total).toBe(0);
    // A lista de categorias não é afetada pelos filtros, para se poder trocar.
    expect(page.facets.categories.map((entry) => entry.id)).toEqual(
      expect.arrayContaining([
        categoryId,
        otherCategoryId,
        publishedCategoryId,
      ]),
    );
  });

  it("só devolve ACTIVE e calcula o total sobre todo o catálogo filtrado", async () => {
    const page = await searchListings({
      db,
      input: { kind: "offer", categoryId, limit: 2 },
    });

    expect(page.items).toHaveLength(2);
    expect(page.total).toBe(5);
    expect(page.nextCursor).not.toBeNull();

    const next = await searchListings({
      db,
      input: {
        kind: "offer",
        categoryId,
        limit: 2,
        cursor: page.nextCursor ?? undefined,
      },
    });

    expect(next.total).toBe(5);
    expect(
      new Set([...page.items, ...next.items].map((item) => item.id)).size,
    ).toBe(4);
    expect(
      [...page.items, ...next.items].map((item) => item.title),
    ).not.toContain("Fresagem secreta em rascunho");
    expect(
      [...page.items, ...next.items].map((item) => item.title),
    ).not.toContain("Fresagem secreta pausada");
    expect(
      [...page.items, ...next.items].map((item) => item.title),
    ).not.toContain("Fresagem secreta arquivada");
  });

  it("ordena por capacidade em SQL, com nulls no fim", async () => {
    const page = await searchListings({
      db,
      input: { kind: "offer", categoryId, sort: "capacity", limit: 50 },
    });

    expect(titles(page)).toEqual([
      "Armazém seco 2000 m²",
      "Fresagem CNC de precisão",
      "Câmara frigorífica 800 m²",
      "Torneamento CNC de eixos",
      "Empilhador eléctrico para aluguer",
    ]);
  });

  it("usa publishedAt no sort de recentes", async () => {
    const page = await searchListings({
      db,
      input: {
        kind: "offer",
        categoryId: publishedCategoryId,
        sort: "recent",
        limit: 50,
      },
    });

    expect(titles(page)).toEqual([
      "Publicada agora, criada há 30 dias",
      "Criada agora, publicada há 20 dias",
    ]);
  });

  it("aplica os filtros também a necessidades", async () => {
    const need = await db.need.create({
      data: {
        organizationId: ids.orgD,
        categoryId,
        title: "Necessidade de fresagem",
        attributes: {
          productionType: "Fresagem",
          materials: ["Aço"],
          monthlyCapacity: 1500,
          availability: "Imediata",
        } as Prisma.InputJsonValue,
        status: "ACTIVE",
        publishedAt: new Date(),
      },
    });

    const page = await searchListings({
      db,
      input: {
        kind: "need",
        categoryId,
        type: "Fresagem",
        material: "Aço",
        minCapacity: 1000,
        availability: "Imediata",
        limit: 50,
      },
    });

    expect(page.items.map((item) => item.id)).toContain(need.id);
    expect(page.total).toBeGreaterThanOrEqual(1);
  });
});

describe("facetas", () => {
  it("devolve facetas e contagens sobre o catálogo ACTIVE", async () => {
    const page = await searchListings({
      db,
      input: { kind: "offer", categoryId, limit: 50 },
    });

    expect(facetValues(page.facets, "categories")).toMatchObject({
      [categoryId]: 5,
      [otherCategoryId]: 1,
      [publishedCategoryId]: 2,
    });
    expect(facetValues(page.facets, "regions")).toEqual({
      [regionA]: 3,
      [regionB]: 2,
    });
    expect(facetValues(page.facets, "types")).toEqual({
      Fresagem: 1,
      Torneamento: 1,
      "Temperatura controlada": 1,
      "Armazém seco": 1,
      "Empilhador eléctrico": 1,
    });
    expect(facetValues(page.facets, "materials")).toEqual({
      Alumínio: 1,
      Aço: 2,
    });
    expect(facetValues(page.facets, "certifications")).toEqual({
      "ISO 9001": 5,
      AS9100: 3,
    });
    expect(facetValues(page.facets, "availability")).toEqual({
      Imediata: 3,
      "2 semanas": 1,
    });
    expect(facetValues(page.facets, "materials").Ouro).toBeUndefined();
    expect(facetValues(page.facets, "certifications").Segredo).toBeUndefined();
  });

  it("limita as facetas de valor à categoria mas mantém todas as categorias", async () => {
    const scoped = await searchListings({
      db,
      input: {
        kind: "offer",
        categoryId,
        type: "Fresagem",
        region: regionA,
        limit: 50,
      },
    });

    expect(facetValues(scoped.facets, "categories")).toMatchObject({
      [categoryId]: 5,
      [otherCategoryId]: 1,
      [publishedCategoryId]: 2,
    });
    expect(facetValues(scoped.facets, "regions")).toEqual({
      [regionA]: 3,
      [regionB]: 2,
    });

    const other = await searchListings({
      db,
      input: {
        kind: "offer",
        categoryId: otherCategoryId,
        limit: 50,
      },
    });

    expect(facetValues(other.facets, "categories")).toMatchObject({
      [categoryId]: 5,
      [otherCategoryId]: 1,
      [publishedCategoryId]: 2,
    });
    expect(Object.keys(facetValues(other.facets, "regions"))).toEqual([
      regionA,
    ]);
  });

  it("indica os filtros que se aplicam à categoria selecionada", async () => {
    const equipmentCategory = await db.category.create({
      data: {
        name: "Filtros equipamento",
        slug: `filters-equipment-${suffix}`,
        attributeDefinitions: {
          create: [
            {
              name: "Tipo de equipamento",
              key: "equipmentType",
              dataType: "STRING",
              isFilterable: true,
            },
          ],
        },
      },
    });
    categoryIds.push(equipmentCategory.id);

    await createOfferFixture({
      key: "filterSupportEquipment",
      organizationId: ids.orgD,
      categoryId: equipmentCategory.id,
      title: "Equipamento para filtros",
      attributes: { equipmentType: "Empilhador" },
    });

    const equipment = await searchListings({
      db,
      input: { kind: "offer", categoryId: equipmentCategory.id, limit: 50 },
    });

    expect(equipment.facets.filterSupport).toEqual({
      typeKey: "equipmentType",
      temperature: false,
      minCapacity: false,
    });

    const full = await searchListings({
      db,
      input: { kind: "offer", categoryId, limit: 50 },
    });

    expect(full.facets.filterSupport).toEqual({
      typeKey: "productionType",
      temperature: true,
      minCapacity: true,
    });
  });
});

describe("publishedAt", () => {
  it("preenche ao publicar e preserva ao editar, pausar e arquivar", async () => {
    const organizationId = ids.orgE;

    const active = await createOffer({
      db,
      organizationId,
      role: "owner",
      input: {
        categoryId: publishedCategoryId,
        title: "Oferta publicada",
        attributes: {},
        status: "ACTIVE",
      },
    });

    expect(active.publishedAt).toBeInstanceOf(Date);

    const draft = await createOffer({
      db,
      organizationId,
      role: "owner",
      input: {
        categoryId: publishedCategoryId,
        title: "Oferta rascunho",
        attributes: {},
        status: "DRAFT",
      },
    });

    expect(draft.publishedAt).toBeNull();

    const published = await updateOffer({
      db,
      organizationId,
      role: "owner",
      offerId: draft.id,
      input: { status: "ACTIVE" },
    });

    const firstPublishedAt = published.publishedAt;
    expect(firstPublishedAt).toBeInstanceOf(Date);

    const edited = await updateOffer({
      db,
      organizationId,
      role: "owner",
      offerId: published.id,
      input: { title: "Oferta publicada editada" },
    });

    expect(edited.publishedAt?.getTime()).toBe(firstPublishedAt?.getTime());

    const paused = await updateOffer({
      db,
      organizationId,
      role: "owner",
      offerId: published.id,
      input: { status: "PAUSED" },
    });

    expect(paused.publishedAt?.getTime()).toBe(firstPublishedAt?.getTime());

    // Repúblicar renova a data.
    await db.offer.update({
      where: { id: published.id },
      data: { publishedAt: daysAgo(15) },
    });

    const republished = await updateOffer({
      db,
      organizationId,
      role: "owner",
      offerId: published.id,
      input: { status: "ACTIVE" },
    });

    expect(republished.publishedAt?.getTime()).toBeGreaterThan(
      daysAgo(15).getTime(),
    );

    const archived = await archiveOffer({
      db,
      organizationId,
      role: "owner",
      offerId: published.id,
    });

    expect(archived.publishedAt?.getTime()).toBe(
      republished.publishedAt?.getTime(),
    );
  });

  it("aplica a mesma regra a necessidades", async () => {
    const organizationId = ids.orgE;

    const active = await createNeed({
      db,
      organizationId,
      role: "owner",
      input: {
        categoryId: publishedCategoryId,
        title: "Necessidade publicada",
        attributes: {},
        status: "ACTIVE",
      },
    });

    expect(active.publishedAt).toBeInstanceOf(Date);

    const draft = await createNeed({
      db,
      organizationId,
      role: "owner",
      input: {
        categoryId: publishedCategoryId,
        title: "Necessidade rascunho",
        attributes: {},
        status: "DRAFT",
      },
    });

    expect(draft.publishedAt).toBeNull();

    const published = await updateNeed({
      db,
      organizationId,
      role: "owner",
      needId: draft.id,
      input: { status: "ACTIVE" },
    });

    expect(published.publishedAt).toBeInstanceOf(Date);
  });
});

describe("quota concorrente", () => {
  it("duas criações concorrentes de ofertas não ultrapassam três", async () => {
    const organizationId = ids.orgF;

    for (let index = 0; index < 2; index += 1) {
      await createOffer({
        db,
        organizationId,
        role: "owner",
        input: {
          categoryId,
          title: `Oferta concorrente ${index}`,
          attributes: {},
          status: "ACTIVE",
        },
      });
    }

    const results = await Promise.allSettled([
      createOffer({
        db,
        organizationId,
        role: "owner",
        input: {
          categoryId,
          title: "Oferta concorrente 3",
          attributes: {},
          status: "ACTIVE",
        },
      }),
      createOffer({
        db,
        organizationId,
        role: "owner",
        input: {
          categoryId,
          title: "Oferta concorrente 4",
          attributes: {},
          status: "ACTIVE",
        },
      }),
      createOffer({
        db,
        organizationId,
        role: "owner",
        input: {
          categoryId,
          title: "Oferta concorrente 5",
          attributes: {},
          status: "ACTIVE",
        },
      }),
    ]);

    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    const count = await db.offer.count({
      where: { organizationId, status: { not: "ARCHIVED" } },
    });

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(2);
    expect(count).toBe(3);
    expect(count).toBeLessThanOrEqual(3);

    for (const result of rejected) {
      expect(result.reason).toMatchObject({ code: "FORBIDDEN" });
    }
  });

  it("duas criações concorrentes de necessidades não ultrapassam três", async () => {
    const organizationId = ids.orgF;

    for (let index = 0; index < 2; index += 1) {
      await createNeed({
        db,
        organizationId,
        role: "owner",
        input: {
          categoryId,
          title: `Necessidade concorrente ${index}`,
          attributes: {},
          status: "ACTIVE",
        },
      });
    }

    const results = await Promise.allSettled([
      createNeed({
        db,
        organizationId,
        role: "owner",
        input: {
          categoryId,
          title: "Necessidade concorrente 3",
          attributes: {},
          status: "ACTIVE",
        },
      }),
      createNeed({
        db,
        organizationId,
        role: "owner",
        input: {
          categoryId,
          title: "Necessidade concorrente 4",
          attributes: {},
          status: "ACTIVE",
        },
      }),
      createNeed({
        db,
        organizationId,
        role: "owner",
        input: {
          categoryId,
          title: "Necessidade concorrente 5",
          attributes: {},
          status: "ACTIVE",
        },
      }),
    ]);

    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const count = await db.need.count({
      where: { organizationId, status: { not: "ARCHIVED" } },
    });

    expect(fulfilled).toHaveLength(1);
    expect(count).toBe(3);
    expect(count).toBeLessThanOrEqual(3);
  });
});
