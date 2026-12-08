import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "@/server/api/root";
import type { Context } from "@/server/api/trpc";
import { getPrisma } from "@/server/db/client";
import { acceptContract } from "@/server/modules/contracts/service";
import { searchListings } from "@/server/modules/search/service";

const db = getPrisma();
const suffix = randomUUID().slice(0, 8);
const createdOrganizationIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdUserIds: string[] = [];

let categoryId: string;
let otherCategoryId: string;
let organizationId: string;
let otherOrganizationId: string;
let needCategoryId: string;

const contractUserId = randomUUID();
const noContractUserId = randomUUID();

const ids: Record<string, string> = {};

function context(): Context {
  return {
    db,
    session: null,
    headers: new Headers(),
    locale: "pt",
    activeOrganizationId: null,
    membership: null,
  };
}

function authenticatedContext(): Context {
  return {
    ...context(),
    session: {
      session: { id: "search-test-session", activeOrganizationId: null },
      user: {
        id: "search-test-user",
        email: "search-test@example.com",
        name: "Search test",
        emailVerified: true,
        locale: "pt",
      },
    } as unknown as Context["session"],
  };
}

function organizationContext(args: {
  organizationId: string;
  userId: string;
  role?: string;
}): Context {
  return {
    db,
    session: {
      session: {
        id: `session-${args.userId}`,
        activeOrganizationId: args.organizationId,
      },
      user: {
        id: args.userId,
        email: `user-${args.userId}@test.local`,
        name: "Search test",
        emailVerified: true,
        locale: "pt",
      },
    } as unknown as Context["session"],
    headers: new Headers(),
    locale: "pt",
    activeOrganizationId: args.organizationId,
    membership: {
      id: `member-${args.userId}`,
      role: args.role ?? "owner",
    },
  };
}

async function createOffer(input: {
  key: string;
  title: string;
  description?: string;
  status?: "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";
  category?: string;
}) {
  const offer = await db.offer.create({
    data: {
      organizationId,
      categoryId: input.category ?? categoryId,
      title: input.title,
      description: input.description,
      attributes: { capacity: 100 },
      status: input.status ?? "ACTIVE",
    },
  });

  ids[input.key] = offer.id;
  return offer;
}

async function createNeed(input: {
  key: string;
  title: string;
  status?: "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";
}) {
  const need = await db.need.create({
    data: {
      organizationId,
      categoryId: needCategoryId,
      title: input.title,
      attributes: { capacity: 100 },
      status: input.status ?? "ACTIVE",
    },
  });

  ids[input.key] = need.id;
  return need;
}

beforeAll(async () => {
  const category = await db.category.create({
    data: {
      name: "Armazenagem teste",
      slug: `search-test-${suffix}`,
      attributeDefinitions: {
        create: [
          {
            name: "Capacidade",
            key: "capacity",
            dataType: "NUMBER",
            isRequired: false,
          },
        ],
      },
    },
  });
  categoryId = category.id;
  createdCategoryIds.push(category.id);

  const otherCategory = await db.category.create({
    data: {
      name: "Outra categoria teste",
      slug: `search-other-${suffix}`,
    },
  });
  otherCategoryId = otherCategory.id;
  createdCategoryIds.push(otherCategory.id);

  const needCategory = await db.category.create({
    data: {
      name: "Necessidades teste",
      slug: `search-need-${suffix}`,
    },
  });
  needCategoryId = needCategory.id;
  createdCategoryIds.push(needCategory.id);

  organizationId = randomUUID();
  await db.organization.create({
    data: {
      id: organizationId,
      name: "Empresa Pesquisa A",
      slug: `search-a-${suffix}`,
      profile: { create: { city: "Braga", region: "PT-03" } },
      metadata: JSON.stringify({
        contactName: "Contacto Secreto",
        contactEmail: "secreto@example.com",
        contactPhone: "910000099",
      }),
    },
  });
  createdOrganizationIds.push(organizationId);

  otherOrganizationId = randomUUID();
  await db.organization.create({
    data: {
      id: otherOrganizationId,
      name: "Empresa Pesquisa B",
      slug: `search-b-${suffix}`,
      profile: { create: { city: "Porto", region: "PT-13" } },
      metadata: JSON.stringify({
        contactName: "Outro Contacto",
        contactEmail: "outro@example.com",
        contactPhone: "910000098",
      }),
    },
  });
  createdOrganizationIds.push(otherOrganizationId);

  // A organização A tem contrato ativo; a B serve para provar que `byId` fica
  // bloqueado sem contrato. Os utilizadores existem para satisfazer a relação
  // `acceptedByUserId` e a associação exigida pelo contexto autenticado.
  await db.user.createMany({
    data: [
      {
        id: contractUserId,
        name: "Search contract user",
        email: `search-contract-${suffix}@test.local`,
      },
      {
        id: noContractUserId,
        name: "Search no-contract user",
        email: `search-no-contract-${suffix}@test.local`,
      },
    ],
  });
  createdUserIds.push(contractUserId, noContractUserId);

  await db.member.createMany({
    data: [
      {
        id: randomUUID(),
        organizationId,
        userId: contractUserId,
        role: "owner",
      },
      {
        id: randomUUID(),
        organizationId: otherOrganizationId,
        userId: noContractUserId,
        role: "owner",
      },
    ],
  });

  await acceptContract({
    db,
    organizationId,
    userId: contractUserId,
    role: "owner",
  });

  await createOffer({
    key: "frio1",
    title: "Câmara frigorífica 200 paletes",
    description: "Armazenagem a -18 °C para congelados.",
  });
  await createOffer({
    key: "frio2",
    title: "Armazém frigorificado 800 m²",
    description: "Espaço refrigerado para produtos frescos.",
  });
  await createOffer({
    key: "packing",
    title: "Co-packing para marcas",
    description: "Serviço de acondicionamento primário e secundário.",
  });
  await createOffer({
    key: "machining",
    title: "Maquinação CNC e fresagem",
    description: "Peças metálicas em pequenas séries.",
  });
  await createOffer({
    key: "draft",
    title: "Câmara frigorífica secreta em rascunho",
    status: "DRAFT",
  });
  await createOffer({
    key: "paused",
    title: "Armazém frigorificado secreto pausado",
    status: "PAUSED",
  });
  await createOffer({
    key: "archived",
    title: "Armazém secreto arquivado",
    status: "ARCHIVED",
  });
  await createOffer({
    key: "otherCategory",
    title: "Armazém frigorificado noutra categoria",
    category: otherCategoryId,
  });

  for (let index = 1; index <= 51; index += 1) {
    await createOffer({
      key: `page${index}`,
      title: `Paginação teste ${index}`,
      category: otherCategoryId,
    });
  }

  await createNeed({
    key: "needActive",
    title: "Preciso de armazenagem frigorífica",
  });
  await createNeed({
    key: "needDraft",
    title: "Necessidade secreta em rascunho",
    status: "DRAFT",
  });
});

afterAll(async () => {
  await db.organization.deleteMany({
    where: { id: { in: createdOrganizationIds } },
  });
  await db.category.deleteMany({ where: { id: { in: createdCategoryIds } } });
  await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
});

function titles(page: { items: Array<{ title: string }> }) {
  return page.items.map((item) => item.title);
}

describe("pesquisa lexical", () => {
  it("encontra acentos e sinónimos e só devolve ACTIVE", async () => {
    const cold = await searchListings({
      db,
      input: { kind: "offer", q: "frigorifico", limit: 20 },
    });
    expect(titles(cold)).toContain("Câmara frigorífica 200 paletes");
    expect(titles(cold)).toContain("Armazém frigorificado 800 m²");
    expect(titles(cold)).not.toContain(
      "Câmara frigorífica secreta em rascunho",
    );
    expect(titles(cold)).not.toContain("Armazém frigorificado secreto pausado");

    const warehouse = await searchListings({
      db,
      input: { kind: "offer", q: "armazem frigorifico", limit: 20 },
    });
    expect(titles(warehouse)).toContain("Armazém frigorificado 800 m²");

    const packing = await searchListings({
      db,
      input: { kind: "offer", q: "embalagem", limit: 20 },
    });
    expect(titles(packing)).toContain("Co-packing para marcas");

    const machining = await searchListings({
      db,
      input: { kind: "offer", q: "usinagem", limit: 20 },
    });
    expect(titles(machining)).toContain("Maquinação CNC e fresagem");
  });

  it("tolera gralhas no título via trigram", async () => {
    const page = await searchListings({
      db,
      input: { kind: "offer", q: "armazem frigorifco", limit: 20 },
    });

    expect(titles(page)).toContain("Armazém frigorificado 800 m²");
  });

  it("nunca devolve DRAFT, PAUSED ou ARCHIVED", async () => {
    const page = await searchListings({
      db,
      input: { kind: "offer", q: "secreto", limit: 50 },
    });

    expect(page.items).toHaveLength(0);

    const browse = await searchListings({
      db,
      input: { kind: "offer", categoryId, limit: 50 },
    });
    const returned = new Set(browse.items.map((item) => item.id));

    expect(returned.has(ids.frio1)).toBe(true);
    expect(returned.has(ids.draft)).toBe(false);
    expect(returned.has(ids.paused)).toBe(false);
    expect(returned.has(ids.archived)).toBe(false);
  });

  it("filtra a categoria no servidor", async () => {
    const page = await searchListings({
      db,
      input: {
        kind: "offer",
        q: "armazem frigorifico",
        categoryId,
        limit: 20,
      },
    });

    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every((item) => item.category.id === categoryId)).toBe(
      true,
    );
    expect(page.items.map((item) => item.id)).not.toContain(ids.otherCategory);
  });

  it("pagina de forma estável, sem duplicados, acima de 48 itens", async () => {
    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;

    do {
      const page = await searchListings({
        db,
        input: {
          kind: "offer",
          q: "paginacao",
          categoryId: otherCategoryId,
          limit: 10,
          cursor,
        },
      });

      seen.push(...page.items.map((item) => item.id));
      cursor = page.nextCursor ?? undefined;
      pages += 1;
    } while (cursor && pages < 20);

    expect(seen).toHaveLength(51);
    expect(new Set(seen).size).toBe(51);
    expect(cursor).toBeUndefined();
  });

  it("pesquisa necessidades e aplica o mesmo isolamento", async () => {
    const page = await searchListings({
      db,
      input: { kind: "need", q: "armazenagem", limit: 20 },
    });

    expect(page.items.map((item) => item.id)).toContain(ids.needActive);
    expect(page.items.map((item) => item.id)).not.toContain(ids.needDraft);
  });

  it("rejeita um cursor inválido com BAD_REQUEST", async () => {
    const caller = appRouter.createCaller(authenticatedContext());

    await expect(
      caller.search.listings({
        kind: "offer",
        q: "frigorifico",
        cursor: "lixo",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("leitura reservada a utilizadores autenticados", () => {
  it("rejeita pesquisa, listagens e perfis sem sessão", async () => {
    const caller = appRouter.createCaller(context());

    await expect(
      caller.search.listings({ kind: "offer", q: "frigorifico" }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.offer.listPublic({ limit: 20 })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(caller.offer.byId({ id: ids.frio1 })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(
      caller.offer.publicById({ id: ids.frio1 }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.need.listPublic({ limit: 20 })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(
      caller.need.byId({ id: ids.needActive }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      caller.need.publicById({ id: ids.needActive }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      caller.company.bySlug({ slug: `search-a-${suffix}` }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("permite a consulta autenticada sem contactos nem metadata", async () => {
    const caller = appRouter.createCaller(
      organizationContext({
        organizationId,
        userId: contractUserId,
      }),
    );

    const search = await caller.search.listings({
      kind: "offer",
      q: "frigorifico",
      limit: 20,
    });
    const list = await caller.offer.listPublic({ limit: 50 });
    const detail = await caller.offer.byId({ id: ids.frio1 });
    const needs = await caller.need.listPublic({ limit: 50 });
    const needDetail = await caller.need.byId({ id: ids.needActive });
    const company = await caller.company.bySlug({
      slug: `search-a-${suffix}`,
    });

    expect(search.items.length).toBeGreaterThan(0);
    expect(list.items.length).toBeGreaterThan(0);
    expect(detail?.id).toBe(ids.frio1);
    expect(detail?.description).toBe("Armazenagem a -18 °C para congelados.");
    expect(detail?.attributes).toEqual({ capacity: 100 });
    expect(detail?.reputation).toEqual({
      average: null,
      count: 0,
      published: false,
    });
    expect(needs.items.length).toBeGreaterThan(0);
    expect(needDetail?.id).toBe(ids.needActive);
    expect(needDetail?.reputation).toEqual({
      average: null,
      count: 0,
      published: false,
    });
    expect(company?.id).toBe(organizationId);
    expect(company?.identified).toBe(true);

    const payload = JSON.stringify({
      search,
      list,
      detail,
      needs,
      needDetail,
      company,
    });

    expect(payload).not.toContain("secreto@example.com");
    expect(payload).not.toContain("910000099");
    expect(payload).not.toContain("Contacto Secreto");
    expect(payload).not.toContain("contactEmail");
    expect(payload).not.toContain("contactPhone");
    expect(payload).not.toContain('"metadata"');

    expect(await caller.offer.byId({ id: ids.draft })).toBeNull();
    expect(
      company?.identified ? company.offers.map((offer) => offer.id) : [],
    ).not.toContain(ids.draft);
  });
});

describe("detalhe completo exige contrato ativo", () => {
  it("rejeita byId sem contrato com CONTRACT_REQUIRED", async () => {
    const caller = appRouter.createCaller(
      organizationContext({
        organizationId: otherOrganizationId,
        userId: noContractUserId,
      }),
    );

    await expect(caller.offer.byId({ id: ids.frio1 })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });
    await expect(
      caller.need.byId({ id: ids.needActive }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });
  });

  it("publicById, listPublic e search devolvem apenas o resumo público", async () => {
    const caller = appRouter.createCaller(
      organizationContext({
        organizationId: otherOrganizationId,
        userId: noContractUserId,
      }),
    );

    const offer = await caller.offer.publicById({ id: ids.frio1 });
    const need = await caller.need.publicById({ id: ids.needActive });
    const list = await caller.offer.listPublic({
      categoryId,
      limit: 50,
    });
    const needs = await caller.need.listPublic({
      categoryId: needCategoryId,
      limit: 50,
    });
    const search = await caller.search.listings({
      kind: "offer",
      q: "frigorifico",
      limit: 20,
    });

    expect(offer).toMatchObject({
      kind: "offer",
      id: ids.frio1,
      title: "Câmara frigorífica 200 paletes",
      attributes: { capacity: 100 },
      organization: {
        identified: false,
        blindProfile: {
          sector: null,
          companySize: null,
          region: "PT-03",
          country: null,
          certifications: [],
        },
      },
    });
    expect(offer?.organization).not.toHaveProperty("name");
    expect(offer?.organization).not.toHaveProperty("slug");
    expect(offer?.organization).not.toHaveProperty("profile");
    expect(offer?.category.attributeDefinitions).toEqual([
      expect.objectContaining({ key: "capacity", name: "Capacidade" }),
    ]);
    expect(need).toMatchObject({ kind: "need", id: ids.needActive });
    expect(list.items.some((item) => item.id === ids.frio1)).toBe(true);
    expect(needs.items.some((item) => item.id === ids.needActive)).toBe(true);
    expect(search.items.length).toBeGreaterThan(0);
    expect(await caller.offer.publicById({ id: ids.draft })).toBeNull();
    expect(await caller.need.publicById({ id: ids.needDraft })).toBeNull();

    const items = [offer, need, ...list.items, ...needs.items, ...search.items];

    for (const item of items) {
      if (!item) {
        continue;
      }

      expect(item).not.toHaveProperty("description");
      expect(item).not.toHaveProperty("availabilityType");
      expect(item).toHaveProperty("attributes");
      expect(item.organization.identified).toBe(false);
      expect(item.organization).not.toHaveProperty("name");
      expect(item.organization).not.toHaveProperty("slug");
      expect(item.organization).not.toHaveProperty("profile");
      expect(JSON.stringify(item)).not.toContain("Empresa Pesquisa A");
      expect(JSON.stringify(item)).not.toContain(`search-a-${suffix}`);
    }

    const payload = JSON.stringify({ offer, need, list, needs, search });

    expect(payload).not.toContain("Armazenagem a -18 °C");
    expect(payload).not.toContain('"description"');
    expect(payload).not.toContain('"website"');
    expect(payload).toContain('"attributes"');
    expect(payload).toContain('"capacity":100');
  });
});

describe("reputação nas listagens públicas", () => {
  it("publica o agregado após 3 avaliações e esconde a média abaixo do limite", async () => {
    const authorOffer = await db.offer.create({
      data: {
        organizationId: otherOrganizationId,
        categoryId,
        title: `Oferta de avaliação ${randomUUID()}`,
      },
      select: { id: true },
    });

    async function review(overall: number, comment: string) {
      const introduction = await db.introduction.create({
        data: {
          offerId: ids.frio1,
          requesterListingId: authorOffer.id,
          fromOrganizationId: otherOrganizationId,
          toOrganizationId: organizationId,
          requestedByUserId: noContractUserId,
          status: "ACCEPTED",
          contactRevealedAt: new Date(),
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
        select: { id: true },
      });

      await db.opportunityFeedback.create({
        data: {
          introductionId: introduction.id,
          authorOrganizationId: otherOrganizationId,
          subjectOrganizationId: organizationId,
          overall,
          comment,
        },
      });
    }

    await review(5, "Comentário privado um.");
    await review(3, "Comentário privado dois.");

    const below = await searchListings({
      db,
      input: { kind: "offer", q: "Câmara frigorífica 200 paletes", limit: 20 },
    });
    const belowItem = below.items.find((item) => item.id === ids.frio1);
    const caller = appRouter.createCaller(
      organizationContext({
        organizationId,
        userId: contractUserId,
      }),
    );
    const publicBelow = await caller.offer.publicById({ id: ids.frio1 });

    expect(belowItem?.organization.id).toBe(organizationId);
    expect(belowItem?.reputation).toEqual({
      average: null,
      count: 2,
      published: false,
    });
    expect(publicBelow?.reputation).toEqual({
      average: null,
      count: 2,
      published: false,
    });

    await review(4, "Comentário privado três.");

    const published = await searchListings({
      db,
      input: { kind: "offer", q: "Câmara frigorífica 200 paletes", limit: 20 },
    });
    const publishedItem = published.items.find((item) => item.id === ids.frio1);
    const expected = { average: 4, count: 3, published: true };

    expect(publishedItem?.reputation).toEqual(expected);

    const list = await caller.offer.listPublic({ categoryId, limit: 50 });
    const publicDetail = await caller.offer.publicById({ id: ids.frio1 });
    const fullDetail = await caller.offer.byId({ id: ids.frio1 });
    const needs = await caller.need.listPublic({
      categoryId: needCategoryId,
      limit: 50,
    });
    const needDetail = await caller.need.byId({ id: ids.needActive });

    expect(
      list.items.find((item) => item.id === ids.frio1)?.reputation,
    ).toEqual(expected);
    expect(publicDetail?.reputation).toEqual(expected);
    expect(fullDetail?.reputation).toEqual(expected);
    expect(
      needs.items.find((item) => item.id === ids.needActive)?.reputation,
    ).toEqual(expected);
    expect(needDetail?.reputation).toEqual(expected);

    const payload = JSON.stringify({
      published,
      list,
      publicDetail,
      fullDetail,
    });

    expect(payload).not.toContain(otherOrganizationId);
    expect(payload).not.toContain(noContractUserId);
    expect(payload).not.toContain("Comentário privado");
    expect(payload).not.toContain("authorOrganizationId");
    expect(payload).not.toContain('"comment"');
    expect(payload).not.toContain('"reviews"');
  });
});
