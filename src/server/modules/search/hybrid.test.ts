import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { hybridSearch } from "@/server/modules/search/hybrid";
import type { VectorSearchArgs } from "@/server/modules/search/vector";

const db = {} as PrismaClient;
const embedding = Array.from({ length: 384 }, (_, index) =>
  index === 0 ? 1 : 0,
);

function vectorResult(args: VectorSearchArgs, ids: string[]) {
  return {
    items: ids.map((id, index) => ({
      id,
      kind: args.kind,
      title: id,
      description: null,
      categoryId: "cat",
      categoryName: "Categoria",
      categorySlug: "categoria",
      organizationId: "org",
      organizationName: "Org",
      organizationSlug: "org",
      city: null,
      region: null,
      attributes: {},
      createdAt: new Date(),
      score: 1 - index / 100,
    })),
    durationMs: 1,
    model: args.model,
    dimensions: args.dimensions,
    scope: args.scope ?? "public",
  };
}

describe("hybridSearch", () => {
  it("com flags desligadas devolve lexical sem chamar o vetor", async () => {
    const lexical = vi.fn(async () => [{ id: "a" }, { id: "b" }]);
    const vector = vi.fn();

    const result = await hybridSearch({
      db,
      kind: "offer",
      query: "frio",
      model: "model",
      dimensions: 384,
      limit: 10,
      lexicalSearch: lexical,
      vectorEnabled: false,
      hybridEnabled: false,
      vectorSearchFn: vector,
    });

    expect(lexical).toHaveBeenCalledOnce();
    expect(vector).not.toHaveBeenCalled();
    expect(result.system).toBe("lexical");
    expect(result.items.map((item) => item.id)).toEqual(["a", "b"]);
    expect(result.items[0]?.rrfScore).toBeNull();
    expect(result.degraded).toBe(false);
  });

  it("lê as flags do ambiente e faz fallback lexical", async () => {
    const previousVector = process.env.SEARCH_VECTOR_ENABLED;
    const previousHybrid = process.env.SEARCH_HYBRID_ENABLED;
    process.env.SEARCH_VECTOR_ENABLED = "false";
    process.env.SEARCH_HYBRID_ENABLED = "true";

    try {
      const vector = vi.fn();
      const result = await hybridSearch({
        db,
        kind: "offer",
        query: "frio",
        model: "model",
        dimensions: 384,
        limit: 10,
        lexicalSearch: async () => [{ id: "a" }],
        vectorSearchFn: vector,
      });

      expect(vector).not.toHaveBeenCalled();
      expect(result.system).toBe("lexical");
      expect(result.degraded).toBe(false);
    } finally {
      if (previousVector === undefined) {
        delete process.env.SEARCH_VECTOR_ENABLED;
      } else {
        process.env.SEARCH_VECTOR_ENABLED = previousVector;
      }

      if (previousHybrid === undefined) {
        delete process.env.SEARCH_HYBRID_ENABLED;
      } else {
        process.env.SEARCH_HYBRID_ENABLED = previousHybrid;
      }
    }
  });

  it("funde lexical e vetor com RRF e preserva ranks", async () => {
    const result = await hybridSearch({
      db,
      kind: "offer",
      query: "frio",
      model: "model",
      dimensions: 384,
      limit: 10,
      lexicalSearch: async () => [{ id: "a" }, { id: "b" }],
      vectorSearchFn: async (args) => vectorResult(args, ["b", "c"]),
      queryEmbedding: embedding,
      vectorEnabled: true,
      hybridEnabled: true,
    });

    expect(result.system).toBe("hybrid");
    expect(result.vectorUsed).toBe(true);
    expect(result.items.map((item) => item.id)).toEqual(["b", "a", "c"]);
    expect(result.items[0]?.lexicalRank).toBe(2);
    expect(result.items[0]?.vectorRank).toBe(1);
    expect(result.items[1]?.lexicalRank).toBe(1);
    expect(result.items[1]?.vectorRank).toBeNull();
  });

  it("propaga filtros estruturados para o vector search", async () => {
    const filters = {
      region: "PT-13",
      minCapacity: 100,
      certifications: ["ISO 9001"],
    };
    const captured: VectorSearchArgs[] = [];

    const result = await hybridSearch({
      db,
      kind: "offer",
      query: "frio",
      model: "model",
      dimensions: 384,
      limit: 10,
      filters,
      lexicalSearch: async () => [{ id: "a" }],
      vectorSearchFn: async (args) => {
        captured.push(args);
        return vectorResult(args, ["a", "b"]);
      },
      queryEmbedding: embedding,
      vectorEnabled: true,
      hybridEnabled: true,
    });

    expect(captured).toHaveLength(1);
    expect(captured[0]?.filters).toEqual(filters);
    expect(result.system).toBe("hybrid");
  });

  it("degrada para lexical quando o SQL vetorial falha", async () => {
    const result = await hybridSearch({
      db,
      kind: "offer",
      query: "frio",
      model: "model",
      dimensions: 384,
      limit: 10,
      lexicalSearch: async () => [{ id: "a" }],
      vectorSearchFn: async () => {
        throw new Error("pgvector indisponível");
      },
      queryEmbedding: embedding,
      vectorEnabled: true,
      hybridEnabled: true,
    });

    expect(result.system).toBe("lexical");
    expect(result.degraded).toBe(true);
    expect(result.degradedReason).toBe("pesquisa-vetorial-indisponivel");
    expect(result.items.map((item) => item.id)).toEqual(["a"]);
  });

  it("degrada para lexical quando o provider falha", async () => {
    const result = await hybridSearch({
      db,
      kind: "offer",
      query: "frio",
      model: "model",
      dimensions: 384,
      limit: 10,
      lexicalSearch: async () => [{ id: "a" }],
      provider: {
        id: "falha",
        model: "model",
        modelRevision: "v1",
        dimensions: 384,
        costPerMillionTokensUsd: 0,
        embedDocuments: async () => {
          throw new Error("indisponível");
        },
        embedQuery: async () => {
          throw new Error("indisponível");
        },
      },
      vectorEnabled: true,
      hybridEnabled: true,
    });

    expect(result.degraded).toBe(true);
    expect(result.degradedReason).toBe("embedding-indisponivel");
    expect(result.items.map((item) => item.id)).toEqual(["a"]);
  });

  it("passa o organizationId e o scope ao retrieval vetorial", async () => {
    const vector = vi.fn(async (args: VectorSearchArgs) =>
      vectorResult(args, ["x"]),
    );

    await hybridSearch({
      db,
      kind: "need",
      query: "frio",
      model: "model",
      dimensions: 384,
      limit: 10,
      categoryId: "cat-1",
      organizationId: "org-1",
      scope: "organization",
      lexicalSearch: async () => [],
      vectorSearchFn: vector,
      queryEmbedding: embedding,
      vectorEnabled: true,
      hybridEnabled: true,
    });

    expect(vector).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "need",
        categoryId: "cat-1",
        organizationId: "org-1",
        scope: "organization",
      }),
    );
  });

  it("usa o vetor quando o lexical falha", async () => {
    const result = await hybridSearch({
      db,
      kind: "offer",
      query: "frio",
      model: "model",
      dimensions: 384,
      limit: 10,
      lexicalSearch: async () => {
        throw new Error("FTS indisponível");
      },
      vectorSearchFn: async (args) => vectorResult(args, ["v"]),
      queryEmbedding: embedding,
      vectorEnabled: true,
      hybridEnabled: true,
    });

    expect(result.system).toBe("hybrid");
    expect(result.degraded).toBe(true);
    expect(result.degradedReason).toBe("pesquisa-lexical-indisponivel");
    expect(result.items.map((item) => item.id)).toEqual(["v"]);
  });
});
