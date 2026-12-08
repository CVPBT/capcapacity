import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/server/db/client";
import { getEmbeddingConfig } from "@/server/modules/embeddings/config";
import { MockEmbeddingProvider } from "@/server/modules/embeddings/mock";
import { toVectorLiteral } from "@/server/modules/embeddings/provider";
import { searchListings } from "@/server/modules/search/service";
import { vectorSearch } from "@/server/modules/search/vector";

// Modelo e flags únicos por execução: isolam o teste do corpus real e de
// embeddings de outras execuções.
const previousEnv = {
  provider: process.env.EMBEDDING_PROVIDER,
  model: process.env.EMBEDDING_MODEL,
  dimensions: process.env.EMBEDDING_DIMENSIONS,
  vector: process.env.SEARCH_VECTOR_ENABLED,
  hybrid: process.env.SEARCH_HYBRID_ENABLED,
};
const testModel = `test-hybrid-filters-${randomUUID()}`;

process.env.EMBEDDING_PROVIDER = "mock";
process.env.EMBEDDING_MODEL = testModel;
process.env.EMBEDDING_DIMENSIONS = "384";
process.env.SEARCH_VECTOR_ENABLED = "true";
process.env.SEARCH_HYBRID_ENABLED = "true";

const db = getPrisma();
const config = getEmbeddingConfig();
const provider = new MockEmbeddingProvider({
  model: config.model,
  modelRevision: config.modelRevision,
  dimensions: config.dimensions,
});

const suffix = randomUUID().slice(0, 8);
const organizationIds: string[] = [];
let categoryId: string;
let portoOfferId: string;
let lisboaOfferId: string;

async function createOrganization(name: string, city: string, region: string) {
  const id = randomUUID();

  await db.organization.create({
    data: {
      id,
      name,
      slug: `hybrid-filters-${suffix}-${organizationIds.length}`,
      profile: { create: { city, region } },
    },
  });

  organizationIds.push(id);
  return id;
}

async function insertEmbedding(args: {
  offerId: string;
  organizationId: string;
  vector: readonly number[];
}) {
  const table = Prisma.raw('"offer_embeddings"');

  await db.$executeRaw(Prisma.sql`
    INSERT INTO ${table} (
      "offerId",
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
      ${args.offerId},
      ${args.organizationId},
      ${config.model},
      ${config.modelRevision},
      ${config.dimensions},
      ${"a".repeat(64)},
      ${toVectorLiteral(args.vector)}::vector(${Prisma.raw(String(config.dimensions))}),
      now(),
      now()
    )
  `);
}

beforeAll(async () => {
  const category = await db.category.create({
    data: {
      name: "Categoria hybrid filtros",
      slug: `hybrid-filters-${suffix}`,
    },
  });
  categoryId = category.id;

  const orgPorto = await createOrganization(
    "Org hybrid Porto",
    "Porto",
    "PT-13",
  );
  const orgLisboa = await createOrganization(
    "Org hybrid Lisboa",
    "Lisboa",
    "PT-11",
  );

  // As duas ofertas têm o mesmo embedding da query. Sem os filtros no SQL
  // vetorial, a oferta de Lisboa entraria como candidata só-vetorial.
  const queryVector = await provider.embedQuery("frigorifico");

  const porto = await db.offer.create({
    data: {
      organizationId: orgPorto,
      categoryId,
      title: "Frigorífico Porto",
      description: "Câmara frigorífica para paletes.",
      attributes: { storageType: "Temperatura controlada", capacity: 200 },
      status: "ACTIVE",
    },
  });
  const lisboa = await db.offer.create({
    data: {
      organizationId: orgLisboa,
      categoryId,
      title: "Frigorífico Lisboa",
      description: "Câmara frigorífica para paletes.",
      attributes: { storageType: "Temperatura controlada", capacity: 100 },
      status: "ACTIVE",
    },
  });

  portoOfferId = porto.id;
  lisboaOfferId = lisboa.id;

  await insertEmbedding({
    offerId: porto.id,
    organizationId: orgPorto,
    vector: queryVector,
  });
  await insertEmbedding({
    offerId: lisboa.id,
    organizationId: orgLisboa,
    vector: queryVector,
  });
});

afterAll(async () => {
  await db.organization.deleteMany({
    where: { id: { in: organizationIds } },
  });
  await db.category.delete({ where: { id: categoryId } }).catch(() => {});

  const restore: Array<[keyof typeof previousEnv, string | undefined]> = [
    ["provider", previousEnv.provider],
    ["model", previousEnv.model],
    ["dimensions", previousEnv.dimensions],
    ["vector", previousEnv.vector],
    ["hybrid", previousEnv.hybrid],
  ];
  const names: Record<keyof typeof previousEnv, string> = {
    provider: "EMBEDDING_PROVIDER",
    model: "EMBEDDING_MODEL",
    dimensions: "EMBEDDING_DIMENSIONS",
    vector: "SEARCH_VECTOR_ENABLED",
    hybrid: "SEARCH_HYBRID_ENABLED",
  };

  for (const [key, value] of restore) {
    if (value === undefined) {
      delete process.env[names[key]];
    } else {
      process.env[names[key]] = value;
    }
  }
});

describe("pesquisa híbrida com filtros", () => {
  it("pré-condição: sem filtros, ambas as ofertas são candidatas vetoriais", async () => {
    const result = await vectorSearch({
      db,
      kind: "offer",
      queryEmbedding: await provider.embedQuery("frigorifico"),
      model: config.model,
      dimensions: config.dimensions,
      limit: 100,
      categoryId,
      scope: "public",
    });
    const ids = result.items.map((item) => item.id);

    expect(ids).toContain(portoOfferId);
    expect(ids).toContain(lisboaOfferId);
  });

  it("aplica o filtro de região também aos candidatos vetoriais", async () => {
    const page = await searchListings({
      db,
      input: {
        kind: "offer",
        q: "frigorifico",
        categoryId,
        region: "PT-13",
        limit: 20,
      },
    });
    const ids = page.items.map((item) => item.id);

    expect(ids).toContain(portoOfferId);
    expect(ids).not.toContain(lisboaOfferId);
  });

  it("aplica o filtro de capacidade mínima também aos candidatos vetoriais", async () => {
    const page = await searchListings({
      db,
      input: {
        kind: "offer",
        q: "frigorifico",
        categoryId,
        minCapacity: 150,
        limit: 20,
      },
    });
    const ids = page.items.map((item) => item.id);

    expect(ids).toContain(portoOfferId);
    expect(ids).not.toContain(lisboaOfferId);
  });
});
