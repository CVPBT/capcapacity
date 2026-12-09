import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/server/db/client";
import { toVectorLiteral } from "@/server/modules/embeddings/provider";
import { getMatch, listMatches } from "@/server/modules/matching/service";

const db = getPrisma();
const createdOrganizationIds: string[] = [];
const createdCategoryIds: string[] = [];
let categoryId: string;

async function createOrganization(
  name: string,
  contact: { name: string; email: string; phone: string },
  city?: string,
  region?: string,
) {
  const id = randomUUID();

  await db.organization.create({
    data: {
      id,
      name,
      slug: `test-${randomUUID()}`,
      metadata: JSON.stringify({
        contactName: contact.name,
        contactEmail: contact.email,
        contactPhone: contact.phone,
      }),
      ...(city || region ? { profile: { create: { city, region } } } : {}),
    },
  });

  createdOrganizationIds.push(id);
  return id;
}

async function createPair(
  offerOrganizationId: string,
  needOrganizationId: string,
  options?: {
    categoryId?: string;
    offerAttributes?: Record<string, string | number | boolean>;
    needAttributes?: Record<string, string | number | boolean>;
  },
) {
  const suffix = randomUUID();

  const offer = await db.offer.create({
    data: {
      organizationId: offerOrganizationId,
      categoryId: options?.categoryId ?? categoryId,
      title: `Oferta teste ${suffix}`,
      attributes: options?.offerAttributes ?? { capacity: 100 },
      status: "ACTIVE",
    },
  });

  const need = await db.need.create({
    data: {
      organizationId: needOrganizationId,
      categoryId: options?.categoryId ?? categoryId,
      title: `Necessidade teste ${suffix}`,
      attributes: options?.needAttributes ?? { capacity: 100 },
      status: "ACTIVE",
    },
  });

  return { offer, need };
}

async function insertEmbedding(args: {
  kind: "offer" | "need";
  listingId: string;
  organizationId: string;
  model: string;
  dimensions: number;
  vector: readonly number[];
}): Promise<void> {
  const table =
    args.kind === "offer"
      ? Prisma.raw('"offer_embeddings"')
      : Prisma.raw('"need_embeddings"');
  const foreignKey =
    args.kind === "offer" ? Prisma.raw('"offerId"') : Prisma.raw('"needId"');

  await db.$executeRaw(Prisma.sql`
    INSERT INTO ${table} (
      ${foreignKey},
      "organizationId",
      "model",
      "modelRevision",
      "dimensions",
      "contentHash",
      "embedding",
      "createdAt",
      "updatedAt"
    )
    VALUES (
      ${args.listingId},
      ${args.organizationId},
      ${args.model},
      ${"test-revision"},
      ${args.dimensions},
      ${"b".repeat(64)},
      ${toVectorLiteral(args.vector)}::vector(${Prisma.raw(String(args.dimensions))}),
      now(),
      now()
    )
  `);
}

beforeAll(async () => {
  const category = await db.category.create({
    data: {
      name: "Categoria de teste",
      slug: `test-${randomUUID()}`,
      attributeDefinitions: {
        create: [
          {
            name: "Capacidade",
            key: "capacity",
            dataType: "NUMBER",
            isRequired: true,
          },
        ],
      },
    },
  });

  categoryId = category.id;
  createdCategoryIds.push(category.id);
});

afterAll(async () => {
  await db.organization.deleteMany({
    where: { id: { in: createdOrganizationIds } },
  });
  await db.category.deleteMany({
    where: { id: { in: createdCategoryIds } },
  });
});

describe("contactos nas correspondências", () => {
  it("nunca devolve o contacto da contraparte, em nenhum lado do par", async () => {
    const orgA = await createOrganization("Empresa A", {
      name: "Contacto A",
      email: "a@example.com",
      phone: "910000001",
    });
    const orgB = await createOrganization(
      "Empresa B",
      {
        name: "Contacto B",
        email: "b@example.com",
        phone: "910000002",
      },
      "Porto",
      "PT-13",
    );
    const { offer, need } = await createPair(orgA, orgB);

    const matchesA = await listMatches({
      db,
      organizationId: orgA,
      scope: "all",
    });
    const pairA = matchesA.find(
      (match) => match.offerId === offer.id && match.needId === need.id,
    );

    expect(pairA).toBeDefined();
    expect(pairA?.contact).toBeNull();
    expect(pairA?.counterpart.organization).not.toHaveProperty("name");
    expect(pairA?.counterpart.organization).not.toHaveProperty("slug");
    expect(pairA?.counterpart.organization).not.toHaveProperty("metadata");
    expect(pairA?.counterpart.organization).not.toHaveProperty("profile");
    expect(pairA?.counterpart.organization).not.toHaveProperty("city");
    expect(pairA?.counterpart.organization).not.toHaveProperty("region");
    expect(JSON.stringify(matchesA)).not.toContain("b@example.com");

    const matchesB = await listMatches({
      db,
      organizationId: orgB,
      scope: "all",
    });
    const pairB = matchesB.find(
      (match) => match.offerId === offer.id && match.needId === need.id,
    );

    expect(pairB).toBeDefined();
    expect(pairB?.contact).toBeNull();
    expect(JSON.stringify(matchesB)).not.toContain("a@example.com");
    expect(pairB?.counterpart.organization).not.toHaveProperty("name");
    expect(pairB?.counterpart.organization).not.toHaveProperty("slug");
    expect(pairB?.counterpart.organization).not.toHaveProperty("city");
    expect(pairB?.counterpart.organization).not.toHaveProperty("region");
  });

  it("não expõe contactos a empresas sem publicações no par", async () => {
    const orgA = await createOrganization("Empresa C", {
      name: "Contacto C",
      email: "c@example.com",
      phone: "910000003",
    });
    const orgB = await createOrganization("Empresa D", {
      name: "Contacto D",
      email: "d@example.com",
      phone: "910000004",
    });
    const orgE = await createOrganization("Empresa E", {
      name: "Contacto E",
      email: "e@example.com",
      phone: "910000005",
    });
    await createPair(orgA, orgB);

    const matches = await listMatches({
      db,
      organizationId: orgE,
      scope: "all",
    });

    expect(matches).toEqual([]);
  });

  it("mantém contact nulo mesmo quando a contraparte não publicou contactos", async () => {
    const orgA = await createOrganization("Empresa F", {
      name: "Contacto F",
      email: "f@example.com",
      phone: "910000006",
    });
    const orgB = await createOrganization("Empresa G", {
      name: "",
      email: "",
      phone: "",
    });
    const { offer, need } = await createPair(orgA, orgB);

    const matches = await listMatches({
      db,
      organizationId: orgA,
      scope: "all",
    });
    const pair = matches.find(
      (match) => match.offerId === offer.id && match.needId === need.id,
    );

    expect(pair).toBeDefined();
    expect(pair?.contact).toBeNull();
  });
});

describe("detalhe de uma correspondência", () => {
  it("devolve o par às empresas participantes e esconde-o de terceiros", async () => {
    const orgA = await createOrganization("Empresa H", {
      name: "Contacto H",
      email: "h@example.com",
      phone: "910000008",
    });
    const orgB = await createOrganization("Empresa I", {
      name: "Contacto I",
      email: "i@example.com",
      phone: "910000009",
    });
    const outsider = await createOrganization("Empresa J", {
      name: "Contacto J",
      email: "j@example.com",
      phone: "910000010",
    });
    const { offer, need } = await createPair(orgA, orgB);

    const fromOwnOffer = await getMatch({
      db,
      organizationId: orgA,
      offerId: offer.id,
      needId: need.id,
    });
    expect(fromOwnOffer?.id).toBe(`${offer.id}:${need.id}`);
    expect(fromOwnOffer?.ownKind).toBe("offer");

    const fromOwnNeed = await getMatch({
      db,
      organizationId: orgB,
      offerId: offer.id,
      needId: need.id,
    });
    expect(fromOwnNeed?.id).toBe(`${offer.id}:${need.id}`);
    expect(fromOwnNeed?.ownKind).toBe("need");

    const hidden = await getMatch({
      db,
      organizationId: outsider,
      offerId: offer.id,
      needId: need.id,
    });
    expect(hidden).toBeNull();

    const reversed = await getMatch({
      db,
      organizationId: orgA,
      offerId: need.id,
      needId: offer.id,
    });
    expect(reversed).toBeNull();
  });
});

describe("relevância das correspondências", () => {
  it("ordena por rankingScore em vez de só pela compatibilidade", async () => {
    const category = await db.category.create({
      data: {
        name: "Categoria de ranking",
        slug: `test-${randomUUID()}`,
        attributeDefinitions: {
          create: [
            {
              name: "Capacidade",
              key: "capacity",
              dataType: "NUMBER",
              isRequired: true,
            },
            {
              name: "Prazo de entrega",
              key: "leadTimeDays",
              dataType: "NUMBER",
              isRequired: false,
            },
          ],
        },
      },
    });
    createdCategoryIds.push(category.id);

    const ownOrg = await createOrganization("Empresa ranking", {
      name: "Contacto ranking",
      email: "ranking@example.com",
      phone: "910000007",
    });
    const sparseOrg = await createOrganization("Empresa esparsa", {
      name: "",
      email: "",
      phone: "",
    });
    const completeOrg = await createOrganization("Empresa completa", {
      name: "",
      email: "",
      phone: "",
    });

    const { offer, need: sparseNeed } = await createPair(ownOrg, sparseOrg, {
      categoryId: category.id,
      offerAttributes: { capacity: 100, leadTimeDays: 10 },
      needAttributes: { capacity: 100 },
    });

    const { need: completeNeed } = await createPair(ownOrg, completeOrg, {
      categoryId: category.id,
      offerAttributes: { capacity: 100, leadTimeDays: 10 },
      needAttributes: { capacity: 100, leadTimeDays: 12 },
    });

    const matches = await listMatches({
      db,
      organizationId: ownOrg,
      scope: "offer",
      offerId: offer.id,
    });

    const sparse = matches.find((match) => match.needId === sparseNeed.id);
    const complete = matches.find((match) => match.needId === completeNeed.id);

    expect(sparse?.compatibilityScore).toBe(1);
    expect(sparse?.coverageScore).toBe(0.6);
    expect(sparse?.rankingScore).toBe(0.84);

    expect(complete?.compatibilityScore).toBe(0.933);
    expect(complete?.coverageScore).toBe(1);
    expect(complete?.rankingScore).toBe(0.933);

    const sparseIndex = matches.findIndex(
      (match) => match.needId === sparseNeed.id,
    );
    const completeIndex = matches.findIndex(
      (match) => match.needId === completeNeed.id,
    );

    expect(completeIndex).toBeLessThan(sparseIndex);
  });

  it("desempata scores iguais por cosine quando a flag está ligada", async () => {
    const previous = {
      model: process.env.EMBEDDING_MODEL,
      dimensions: process.env.EMBEDDING_DIMENSIONS,
      flag: process.env.MATCHING_SEMANTIC_ENABLED,
    };
    const model = `test-matching-semantic-${randomUUID()}`;
    const dimensions = 384;

    process.env.EMBEDDING_MODEL = model;
    process.env.EMBEDDING_DIMENSIONS = String(dimensions);
    process.env.MATCHING_SEMANTIC_ENABLED = "true";

    try {
      const category = await db.category.create({
        data: {
          name: "Categoria desempate",
          slug: `test-${randomUUID()}`,
          attributeDefinitions: {
            create: [
              {
                name: "Capacidade",
                key: "capacity",
                dataType: "NUMBER",
                isRequired: true,
              },
            ],
          },
        },
      });
      createdCategoryIds.push(category.id);

      const ownOrg = await createOrganization("Empresa desempate", {
        name: "",
        email: "",
        phone: "",
      });
      const closeOrg = await createOrganization("Empresa próxima", {
        name: "",
        email: "",
        phone: "",
      });
      const farOrg = await createOrganization("Empresa distante", {
        name: "",
        email: "",
        phone: "",
      });

      const offer = await db.offer.create({
        data: {
          organizationId: ownOrg,
          categoryId: category.id,
          title: "Oferta desempate",
          attributes: { capacity: 100 },
          status: "ACTIVE",
        },
      });
      const closeNeed = await db.need.create({
        data: {
          organizationId: closeOrg,
          categoryId: category.id,
          title: "Necessidade próxima",
          attributes: { capacity: 100 },
          status: "ACTIVE",
        },
      });
      const farNeed = await db.need.create({
        data: {
          organizationId: farOrg,
          categoryId: category.id,
          title: "Necessidade distante",
          attributes: { capacity: 100 },
          status: "ACTIVE",
        },
      });

      const unit = Array.from({ length: dimensions }, (_, index) =>
        index === 0 ? 1 : 0,
      );
      const orthogonal = Array.from({ length: dimensions }, (_, index) =>
        index === 1 ? 1 : 0,
      );

      await insertEmbedding({
        kind: "offer",
        listingId: offer.id,
        organizationId: ownOrg,
        model,
        dimensions,
        vector: unit,
      });
      await insertEmbedding({
        kind: "need",
        listingId: closeNeed.id,
        organizationId: closeOrg,
        model,
        dimensions,
        vector: unit,
      });
      await insertEmbedding({
        kind: "need",
        listingId: farNeed.id,
        organizationId: farOrg,
        model,
        dimensions,
        vector: orthogonal,
      });

      const matches = await listMatches({
        db,
        organizationId: ownOrg,
        scope: "offer",
        offerId: offer.id,
      });

      expect(matches.map((match) => match.needId)).toEqual([
        closeNeed.id,
        farNeed.id,
      ]);
      expect(matches[0]?.rankingScore).toBe(matches[1]?.rankingScore);
      expect(matches[0]?.semanticScore).toBeCloseTo(1);
      expect(matches[1]?.semanticScore).toBeCloseTo(0);
    } finally {
      if (previous.model === undefined) {
        delete process.env.EMBEDDING_MODEL;
      } else {
        process.env.EMBEDDING_MODEL = previous.model;
      }

      if (previous.dimensions === undefined) {
        delete process.env.EMBEDDING_DIMENSIONS;
      } else {
        process.env.EMBEDDING_DIMENSIONS = previous.dimensions;
      }

      if (previous.flag === undefined) {
        delete process.env.MATCHING_SEMANTIC_ENABLED;
      } else {
        process.env.MATCHING_SEMANTIC_ENABLED = previous.flag;
      }
    }
  });
});

describe("desempate por região", () => {
  it("favorece a mesma região sem excluir as outras", async () => {
    const category = await db.category.create({
      data: {
        name: "Categoria região",
        slug: `test-${randomUUID()}`,
        attributeDefinitions: {
          create: [
            {
              name: "Capacidade",
              key: "capacity",
              dataType: "NUMBER",
              isRequired: true,
            },
            {
              name: "Prazo de entrega",
              key: "leadTimeDays",
              dataType: "NUMBER",
              isRequired: false,
            },
          ],
        },
      },
    });
    createdCategoryIds.push(category.id);

    const ownOrg = await createOrganization(
      "Empresa região própria",
      { name: "", email: "", phone: "" },
      "Braga",
      "PT-03",
    );
    const sameOrg = await createOrganization(
      "Empresa mesma região",
      { name: "", email: "", phone: "" },
      "Guimarães",
      "PT-03",
    );
    const otherOrg = await createOrganization(
      "Empresa outra região",
      { name: "", email: "", phone: "" },
      "Lisboa",
      "PT-11",
    );
    const unknownOrg = await createOrganization("Empresa sem região", {
      name: "",
      email: "",
      phone: "",
    });

    const { offer, need: sameNeed } = await createPair(ownOrg, sameOrg, {
      categoryId: category.id,
      offerAttributes: { capacity: 100, leadTimeDays: 10 },
      needAttributes: { capacity: 100, leadTimeDays: 12 },
    });
    const { need: otherNeed } = await createPair(ownOrg, otherOrg, {
      categoryId: category.id,
      offerAttributes: { capacity: 100, leadTimeDays: 10 },
      needAttributes: { capacity: 100, leadTimeDays: 12 },
    });
    const { need: unknownNeed } = await createPair(ownOrg, unknownOrg, {
      categoryId: category.id,
      offerAttributes: { capacity: 100, leadTimeDays: 10 },
      needAttributes: { capacity: 100, leadTimeDays: 12 },
    });

    const matches = await listMatches({
      db,
      organizationId: ownOrg,
      scope: "offer",
      offerId: offer.id,
    });
    const byNeed = new Map(matches.map((match) => [match.needId, match]));

    expect(byNeed.get(sameNeed.id)?.explanation).not.toHaveProperty("region");
    expect(byNeed.get(sameNeed.id)?.compatibilityScore).toBe(
      byNeed.get(otherNeed.id)?.compatibilityScore,
    );
    expect(byNeed.get(sameNeed.id)?.rankingScore).toBeCloseTo(
      (byNeed.get(otherNeed.id)?.rankingScore ?? 0) + 0.03,
      3,
    );
    expect(matches[0]?.needId).toBe(sameNeed.id);
    expect(matches.map((match) => match.needId)).toEqual(
      expect.arrayContaining([sameNeed.id, otherNeed.id, unknownNeed.id]),
    );
  });
});
