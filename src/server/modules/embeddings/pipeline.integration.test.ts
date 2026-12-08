import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { regionForCity } from "@/features/company/regions";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/server/db/client";
import {
  type EmbeddingProvider,
  getEmbeddingConfig,
} from "@/server/modules/embeddings";
import { MockEmbeddingProvider } from "@/server/modules/embeddings/mock";
import { runWorkerOnce } from "@/server/modules/embeddings/worker";
import { createNeed } from "@/server/modules/needs/service";
import {
  archiveOffer,
  createOffer,
  updateOffer,
} from "@/server/modules/offers/service";
import { vectorSearch } from "@/server/modules/search/vector";

// Modelo único por execução: isola os testes do corpus do PoC e de jobs
// órfãos de execuções anteriores (o worker filtra por `model`).
const previousModel = process.env.EMBEDDING_MODEL;
const previousDimensions = process.env.EMBEDDING_DIMENSIONS;
const previousVectorFlag = process.env.SEARCH_VECTOR_ENABLED;
const testModel = `test-embeddings-${randomUUID()}`;
process.env.EMBEDDING_MODEL = testModel;
process.env.EMBEDDING_DIMENSIONS = "384";
process.env.SEARCH_VECTOR_ENABLED = "true";

const db = getPrisma();
const config = getEmbeddingConfig();
const provider = new MockEmbeddingProvider({
  model: config.model,
  modelRevision: config.modelRevision,
  dimensions: config.dimensions,
});

const createdOrganizationIds: string[] = [];
const createdListingIds: string[] = [];
let categoryId: string;

function vector(dimensions: number, seed = 1): number[] {
  return Array.from({ length: dimensions }, (_, index) =>
    Math.sin(seed + index * 0.01),
  );
}

async function createOrganization(
  name: string,
  city?: string,
): Promise<string> {
  const id = randomUUID();

  await db.organization.create({
    data: {
      id,
      name,
      slug: `test-${randomUUID()}`,
      ...(city
        ? {
            profile: {
              create: { city, region: regionForCity(city) },
            },
          }
        : {}),
    },
  });

  createdOrganizationIds.push(id);
  return id;
}

async function createActiveOffer(
  organizationId: string,
  overrides?: {
    title?: string;
    description?: string;
    attributes?: Record<string, unknown>;
    status?: "DRAFT";
  },
) {
  const offer = await createOffer({
    db,
    organizationId,
    role: "owner",
    input: {
      categoryId,
      title: overrides?.title ?? "Armazém frigorífico de teste",
      description:
        overrides?.description ??
        "Câmara frigorífica para paletes, temperatura controlada.",
      attributes: overrides?.attributes ?? {
        storageType: "Temperatura controlada",
        capacity: 200,
      },
      status: overrides?.status ?? "ACTIVE",
    },
  });

  createdListingIds.push(offer.id);
  return offer;
}

function jobsFor(listingId: string) {
  return db.embeddingJob.findMany({
    where: { listingId },
    orderBy: { createdAt: "desc" },
  });
}

async function embeddingCount(
  kind: "offer" | "need",
  listingId: string,
): Promise<number> {
  const table =
    kind === "offer"
      ? Prisma.raw('"offer_embeddings"')
      : Prisma.raw('"need_embeddings"');
  const foreignKey =
    kind === "offer" ? Prisma.raw('"offerId"') : Prisma.raw('"needId"');

  const rows = await db.$queryRaw<Array<{ count: bigint | number }>>(
    Prisma.sql`
      SELECT count(*) AS "count"
      FROM ${table}
      WHERE ${foreignKey} = ${listingId}
    `,
  );

  return Number(rows[0]?.count ?? 0);
}

async function insertEmbeddingDirect(args: {
  kind: "offer" | "need";
  listingId: string;
  organizationId: string;
}) {
  const table =
    args.kind === "offer"
      ? Prisma.raw('"offer_embeddings"')
      : Prisma.raw('"need_embeddings"');
  const foreignKey =
    args.kind === "offer" ? Prisma.raw('"offerId"') : Prisma.raw('"needId"');
  const literal = `[${vector(config.dimensions, 42).join(",")}]`;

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
      ${config.model},
      ${config.modelRevision},
      ${config.dimensions},
      ${"0".repeat(64)},
      ${literal}::vector(${Prisma.raw(String(config.dimensions))}),
      now(),
      now()
    )
  `);
}

beforeAll(async () => {
  const category = await db.category.create({
    data: {
      name: "Categoria embeddings",
      slug: `test-embeddings-${randomUUID()}`,
      attributeDefinitions: {
        create: [
          {
            name: "Tipo de armazenagem",
            key: "storageType",
            dataType: "STRING",
          },
          {
            name: "Tipo de produção",
            key: "productionType",
            dataType: "STRING",
          },
          {
            name: "Capacidade",
            key: "capacity",
            dataType: "INTEGER",
          },
          {
            name: "Materiais",
            key: "materials",
            dataType: "ARRAY",
          },
          {
            name: "Certificações",
            key: "certifications",
            dataType: "ARRAY",
          },
          {
            name: "Disponibilidade",
            key: "availability",
            dataType: "STRING",
          },
          {
            name: "Temperatura controlada",
            key: "temperatureControlled",
            dataType: "BOOLEAN",
          },
        ],
      },
    },
  });

  categoryId = category.id;
});

afterAll(async () => {
  await db.embeddingJob.deleteMany({
    where: { listingId: { in: createdListingIds } },
  });
  await db.organization.deleteMany({
    where: { id: { in: createdOrganizationIds } },
  });
  await db.category.delete({ where: { id: categoryId } }).catch(() => {});

  if (previousModel === undefined) {
    delete process.env.EMBEDDING_MODEL;
  } else {
    process.env.EMBEDDING_MODEL = previousModel;
  }

  if (previousDimensions === undefined) {
    delete process.env.EMBEDDING_DIMENSIONS;
  } else {
    process.env.EMBEDDING_DIMENSIONS = previousDimensions;
  }

  if (previousVectorFlag === undefined) {
    delete process.env.SEARCH_VECTOR_ENABLED;
  } else {
    process.env.SEARCH_VECTOR_ENABLED = previousVectorFlag;
  }
});

describe("pipeline de embeddings", () => {
  it("enfileira na criação, processa e faz upsert idempotente", async () => {
    const org = await createOrganization("Org pipeline");
    const offer = await createActiveOffer(org);

    const jobs = await jobsFor(offer.id);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.status).toBe("PENDING");
    expect(jobs[0]?.contentHash).toHaveLength(64);

    const first = await runWorkerOnce({ db, provider });
    expect(first.done).toBeGreaterThanOrEqual(1);
    expect(await embeddingCount("offer", offer.id)).toBe(1);

    const doneJobs = await jobsFor(offer.id);
    expect(doneJobs[0]?.status).toBe("DONE");

    // Reprocessar o mesmo job não duplica a linha de embedding.
    const doneJob = doneJobs[0];

    if (!doneJob) {
      throw new Error("Job DONE não encontrado.");
    }

    await db.embeddingJob.update({
      where: { id: doneJob.id },
      data: { status: "PENDING", nextRunAt: new Date() },
    });
    const second = await runWorkerOnce({ db, provider });
    expect(second.skipped).toBeGreaterThanOrEqual(1);
    expect(await embeddingCount("offer", offer.id)).toBe(1);
  });

  it("não enfileira rascunhos e cancela jobs ao arquivar", async () => {
    const org = await createOrganization("Org draft");
    const draft = await createActiveOffer(org, { status: "DRAFT" });

    expect(await jobsFor(draft.id)).toHaveLength(0);

    const active = await createActiveOffer(org, {
      title: "Oferta ativa para arquivar",
    });
    expect((await jobsFor(active.id))[0]?.status).toBe("PENDING");

    await archiveOffer({
      db,
      organizationId: org,
      role: "owner",
      offerId: active.id,
    });

    const archivedJobs = await jobsFor(active.id);
    expect(archivedJobs.every((job) => job.status !== "PENDING")).toBe(true);
    expect(archivedJobs[0]?.status).toBe("CANCELLED");
  });

  it("muda o hash no update e cancela o job obsoleto", async () => {
    const org = await createOrganization("Org update");
    const offer = await createActiveOffer(org, {
      title: "Título original",
    });
    const oldHash = (await jobsFor(offer.id))[0]?.contentHash;

    await updateOffer({
      db,
      organizationId: org,
      role: "owner",
      offerId: offer.id,
      input: { title: "Título novo" },
    });

    const jobs = await jobsFor(offer.id);
    const pending = jobs.filter((job) => job.status === "PENDING");

    expect(pending).toHaveLength(1);
    expect(pending[0]?.contentHash).not.toBe(oldHash);
    expect(jobs.some((job) => job.status === "CANCELLED")).toBe(true);
  });

  it("não cria job quando o conteúdo não mudou", async () => {
    const org = await createOrganization("Org unchanged");
    const offer = await createActiveOffer(org, { title: "Conteúdo estável" });

    await runWorkerOnce({ db, provider });
    const before = await jobsFor(offer.id);

    await updateOffer({
      db,
      organizationId: org,
      role: "owner",
      offerId: offer.id,
      input: { title: "Conteúdo estável" },
    });

    const after = await jobsFor(offer.id);
    expect(after).toHaveLength(before.length);
    expect(after[0]?.status).toBe("DONE");
  });

  it("worker cancela job cujo contentHash ficou obsoleto", async () => {
    const org = await createOrganization("Org stale");
    const offer = await createActiveOffer(org, { title: "Versão antiga" });

    // Update direto no domínio, sem passar pelo serviço (simula escrita
    // concorrente/fora do pipeline). O job antigo fica obsoleto.
    await db.offer.update({
      where: { id: offer.id },
      data: { title: "Versão nova fora do pipeline" },
    });

    await runWorkerOnce({ db, provider });

    const jobs = await jobsFor(offer.id);
    expect(jobs[0]?.status).toBe("CANCELLED");
    expect(await embeddingCount("offer", offer.id)).toBe(0);
  });

  it("faz lease de jobs RUNNING órfãos", async () => {
    const org = await createOrganization("Org lease");
    const offer = await createActiveOffer(org, { title: "Job órfão" });
    const job = (await jobsFor(offer.id))[0];

    if (!job) {
      throw new Error("Job órfão não encontrado.");
    }

    await db.$executeRaw(Prisma.sql`
      UPDATE "embedding_jobs"
      SET "status" = 'RUNNING',
          "attempts" = 1,
          "updatedAt" = now() - interval '30 minutes'
      WHERE "id" = ${String(job.id)}::bigint
    `);

    const report = await runWorkerOnce({ db, provider, leaseMinutes: 15 });
    expect(report.leased).toBe(1);
    expect(report.done).toBeGreaterThanOrEqual(1);
    expect(await embeddingCount("offer", offer.id)).toBe(1);
  });

  it("retry com backoff e FAILED como DLQ, sem PII no erro", async () => {
    const org = await createOrganization("Org failure");
    const offer = await createActiveOffer(org, { title: "Falha controlada" });

    const failingProvider: EmbeddingProvider = {
      id: "failing",
      model: config.model,
      modelRevision: config.modelRevision,
      dimensions: config.dimensions,
      costPerMillionTokensUsd: 0,
      embedDocuments: async () => {
        throw new Error("falha com a@b.com e telefone 912 345 678");
      },
      embedQuery: async () => vector(config.dimensions),
    };

    const first = await runWorkerOnce({
      db,
      provider: failingProvider,
      maxAttempts: 5,
    });
    expect(first.retried).toBe(1);

    const retried = (await jobsFor(offer.id))[0];

    if (!retried) {
      throw new Error("Job retried não encontrado.");
    }

    expect(retried.status).toBe("PENDING");
    expect(retried.attempts).toBe(1);
    expect(retried.nextRunAt.getTime()).toBeGreaterThan(Date.now());

    await db.embeddingJob.update({
      where: { id: retried.id },
      data: { nextRunAt: new Date() },
    });

    const failed = await runWorkerOnce({
      db,
      provider: failingProvider,
      maxAttempts: 1,
    });
    expect(failed.failed).toBe(1);

    const dead = (await jobsFor(offer.id))[0];

    if (!dead) {
      throw new Error("Job FAILED não encontrado.");
    }

    expect(dead.status).toBe("FAILED");
    expect(dead.lastError).not.toContain("a@b.com");
    expect(dead.lastError).not.toContain("912 345 678");
    expect(dead.lastError).toContain("[email]");
    expect(dead.lastError).toContain("[telefone]");
    expect(await embeddingCount("offer", offer.id)).toBe(0);
  });

  it("rejeita vetor com dimensão errada e não escreve embedding", async () => {
    const org = await createOrganization("Org dims");
    const offer = await createActiveOffer(org, { title: "Dimensão errada" });

    const wrongDimensions: EmbeddingProvider = {
      id: "wrong",
      model: config.model,
      modelRevision: config.modelRevision,
      dimensions: config.dimensions,
      costPerMillionTokensUsd: 0,
      embedDocuments: async () => [Array(16).fill(0.1)],
      embedQuery: async () => vector(config.dimensions),
    };

    await runWorkerOnce({
      db,
      provider: wrongDimensions,
      maxAttempts: 1,
    });

    expect((await jobsFor(offer.id))[0]?.status).toBe("FAILED");
    expect(await embeddingCount("offer", offer.id)).toBe(0);
  });

  it("só devolve ACTIVE, projeta campos públicos e isola organização", async () => {
    const orgA = await createOrganization("Org A vetor");
    const orgB = await createOrganization("Org B vetor");
    const offerA = await createActiveOffer(orgA, { title: "Frio org A" });
    const offerB = await createActiveOffer(orgB, { title: "Frio org B" });
    const draft = await createActiveOffer(orgA, {
      title: "Rascunho com embedding",
      status: "DRAFT",
    });

    await runWorkerOnce({ db, provider, batchSize: 50 });
    await insertEmbeddingDirect({
      kind: "offer",
      listingId: draft.id,
      organizationId: orgA,
    });

    const queryEmbedding = vector(config.dimensions, 7);
    const publicResult = await vectorSearch({
      db,
      kind: "offer",
      queryEmbedding,
      model: config.model,
      dimensions: config.dimensions,
      limit: 100,
      categoryId,
      scope: "public",
    });
    const publicIds = publicResult.items.map((item) => item.id);

    expect(publicIds).toContain(offerA.id);
    expect(publicIds).toContain(offerB.id);
    expect(publicIds).not.toContain(draft.id);

    for (const item of publicResult.items) {
      expect(item).not.toHaveProperty("embedding");
      expect(item).not.toHaveProperty("metadata");
      expect(item).not.toHaveProperty("contactEmail");
      expect(item.organizationName).toBeTruthy();
    }

    const privateResult = await vectorSearch({
      db,
      kind: "offer",
      queryEmbedding,
      model: config.model,
      dimensions: config.dimensions,
      limit: 100,
      categoryId,
      organizationId: orgA,
      scope: "organization",
    });

    expect(
      privateResult.items.every((item) => item.organizationId === orgA),
    ).toBe(true);
    expect(privateResult.items.map((item) => item.id)).toContain(offerA.id);
    expect(privateResult.items.map((item) => item.id)).not.toContain(offerB.id);

    await expect(
      vectorSearch({
        db,
        kind: "offer",
        queryEmbedding,
        model: config.model,
        dimensions: config.dimensions,
        limit: 10,
        scope: "organization",
      }),
    ).rejects.toThrow(/organizationId/);
  });

  it("aplica filtros de perfil e JSONB dentro do CTE vetorial", async () => {
    const filterType = `Tipo filtros ${randomUUID()}`;
    const orgPorto = await createOrganization("Org filtros Porto", "Porto");
    const orgLisboa = await createOrganization("Org filtros Lisboa", "Lisboa");

    const frioPorto = await createActiveOffer(orgPorto, {
      title: "Frio filtros Porto",
      attributes: {
        storageType: filterType,
        capacity: 200,
        certifications: ["ISO 9001"],
        availability: "Imediata",
        temperatureControlled: true,
        materials: ["aço"],
      },
    });
    const cortePorto = await createActiveOffer(orgPorto, {
      title: "Corte filtros Porto",
      attributes: {
        productionType: "Corte laser",
        capacity: 50,
        materials: ["alumínio"],
      },
    });
    const frioLisboa = await createActiveOffer(orgLisboa, {
      title: "Frio filtros Lisboa",
      attributes: {
        storageType: filterType,
        capacity: 500,
        certifications: ["ISO 14001"],
        temperatureControlled: false,
      },
    });

    for (const offer of [frioPorto, cortePorto, frioLisboa]) {
      await insertEmbeddingDirect({
        kind: "offer",
        listingId: offer.id,
        organizationId: offer.organizationId,
      });
    }

    const base = {
      db,
      kind: "offer" as const,
      queryEmbedding: vector(config.dimensions, 42),
      model: config.model,
      dimensions: config.dimensions,
      limit: 100,
      categoryId,
      scope: "public" as const,
    };

    async function idsFor(
      filters: Parameters<typeof vectorSearch>[0]["filters"],
    ) {
      const result = await vectorSearch({ ...base, filters });
      return result.items.map((item) => item.id).sort();
    }

    expect(await idsFor({ region: "PT-13" })).toEqual(
      [frioPorto.id, cortePorto.id].sort(),
    );
    expect(await idsFor({ type: filterType })).toEqual(
      [frioPorto.id, frioLisboa.id].sort(),
    );
    expect(await idsFor({ material: "aço" })).toEqual([frioPorto.id]);
    expect(await idsFor({ minCapacity: 300 })).toEqual([frioLisboa.id]);
    expect(await idsFor({ certifications: ["ISO 9001"] })).toEqual([
      frioPorto.id,
    ]);
    expect(await idsFor({ temperature: true })).toEqual([frioPorto.id]);
    expect(await idsFor({ availability: "Imediata" })).toEqual([frioPorto.id]);
    expect(
      await idsFor({
        region: "PT-13",
        type: filterType,
        minCapacity: 100,
      }),
    ).toEqual([frioPorto.id]);
  });

  it("remove embeddings em cascata quando a listagem é apagada", async () => {
    const org = await createOrganization("Org cascade");
    const offer = await createActiveOffer(org, { title: "Cascata" });

    await runWorkerOnce({ db, provider });
    expect(await embeddingCount("offer", offer.id)).toBe(1);

    await db.offer.delete({ where: { id: offer.id } });
    expect(await embeddingCount("offer", offer.id)).toBe(0);
  });

  it("processa necessidades e respeita a flag desligada", async () => {
    const org = await createOrganization("Org need");
    const need = await createNeed({
      db,
      organizationId: org,
      role: "owner",
      input: {
        categoryId,
        title: "Preciso de armazenagem frigorífica",
        description: "200 paletes a -18 °C.",
        attributes: { storageType: "Temperatura controlada" },
        status: "ACTIVE",
      },
    });
    createdListingIds.push(need.id);

    const jobs = await jobsFor(need.id);
    expect(jobs[0]?.listingKind).toBe("need");

    await runWorkerOnce({ db, provider });
    expect(await embeddingCount("need", need.id)).toBe(1);

    const previous = process.env.SEARCH_VECTOR_ENABLED;
    process.env.SEARCH_VECTOR_ENABLED = "false";

    try {
      const orgOff = await createOrganization("Org flag off");
      const offerOff = await createActiveOffer(orgOff, {
        title: "Sem job com flag off",
      });
      expect(await jobsFor(offerOff.id)).toHaveLength(0);
    } finally {
      if (previous === undefined) {
        delete process.env.SEARCH_VECTOR_ENABLED;
      } else {
        process.env.SEARCH_VECTOR_ENABLED = previous;
      }
    }
  });
});
