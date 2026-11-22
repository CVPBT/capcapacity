import { describe, expect, it } from "vitest";
import { MockEmbeddingProvider } from "@/server/modules/embeddings/mock";
import {
  assertDimensions,
  assertValidEmbedding,
  EmbeddingProviderError,
  normalizeEmbedding,
  toVectorLiteral,
} from "@/server/modules/embeddings/provider";

describe("validação de vetores", () => {
  it("aceita a dimensão exata e valores finitos", () => {
    const vector = Array.from({ length: 384 }, () => 0.1);
    expect(() => assertValidEmbedding(vector, 384)).not.toThrow();
  });

  it("rejeita dimensão errada, NaN, infinito e vetor nulo", () => {
    expect(() => assertValidEmbedding([0.1, 0.2], 384)).toThrow(
      EmbeddingProviderError,
    );
    expect(() =>
      assertValidEmbedding([...Array(383).fill(0.1), Number.NaN], 384),
    ).toThrow(/não finitos/);
    expect(() =>
      assertValidEmbedding(
        [...Array(383).fill(0.1), Number.POSITIVE_INFINITY],
        384,
      ),
    ).toThrow(/não finitos/);
    expect(() => assertValidEmbedding(Array(384).fill(0), 384)).toThrow(
      /Vetor nulo/,
    );
  });

  it("rejeita dimensões fora do intervalo suportado", () => {
    expect(() => assertDimensions(127)).toThrow(EmbeddingProviderError);
    expect(() => assertDimensions(3073)).toThrow(EmbeddingProviderError);
    expect(() => assertDimensions(384.5)).toThrow(EmbeddingProviderError);
  });

  it("serializa o literal pgvector e recusa valores não finitos", () => {
    expect(toVectorLiteral([0.1, -0.2])).toBe("[0.1,-0.2]");
    expect(() => toVectorLiteral([Number.NaN])).toThrow(EmbeddingProviderError);
  });

  it("normaliza para norma 1", () => {
    const normalized = normalizeEmbedding([3, 4]);
    expect(normalized).toEqual([0.6, 0.8]);
    expect(Math.hypot(...normalized)).toBeCloseTo(1);
  });
});

describe("MockEmbeddingProvider", () => {
  it("é determinístico, normalizado e sensível ao texto", async () => {
    const provider = new MockEmbeddingProvider({ dimensions: 384 });
    const [first, second] = await provider.embedDocuments([
      "passage: armazém frigorífico",
      "passage: armazém frigorífico",
    ]);
    const [other] = await provider.embedDocuments(["passage: corte laser"]);

    expect(first).toEqual(second);
    expect(first).not.toEqual(other);
    expect(first).toHaveLength(384);
    expect(Math.hypot(...(first ?? []))).toBeCloseTo(1, 5);
  });

  it("devolve um vetor de query diferente do documento", async () => {
    const provider = new MockEmbeddingProvider({ dimensions: 384 });
    const document = await provider.embedDocuments(["passage: frio"]);
    const query = await provider.embedQuery("frio");

    expect(query).toHaveLength(384);
    expect(query).not.toEqual(document[0]);
  });
});
