import { createHash } from "node:crypto";
import {
  assertDimensions,
  assertValidEmbedding,
  type EmbeddingProvider,
  type EmbeddingVector,
  normalizeEmbedding,
} from "@/server/modules/embeddings/provider";

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * Provider determinístico para testes: o mesmo texto devolve sempre o mesmo
 * vetor, com norma 1. Não tem qualquer semântica — nunca usar para medir
 * qualidade de pesquisa.
 */
export class MockEmbeddingProvider implements EmbeddingProvider {
  readonly id: string;
  readonly model: string;
  readonly modelRevision: string;
  readonly dimensions: number;
  readonly costPerMillionTokensUsd = 0;

  constructor(options?: {
    model?: string;
    modelRevision?: string;
    dimensions?: number;
  }) {
    this.model = options?.model ?? "mock-embedding";
    this.modelRevision = options?.modelRevision ?? "mock-v1";
    this.dimensions = assertDimensions(options?.dimensions ?? 384);
    this.id = `mock:${this.model}:${this.modelRevision}`;
  }

  /** Vetor determinístico derivado de SHA-256(texto + modelo). */
  vectorFor(text: string): EmbeddingVector {
    const digest = createHash("sha256")
      .update(`${this.model}:${this.modelRevision}:${text}`)
      .digest();
    const random = mulberry32(digest.readUInt32LE(0));
    const vector = Array.from(
      { length: this.dimensions },
      () => random() * 2 - 1,
    );
    const normalized = normalizeEmbedding(vector);
    assertValidEmbedding(normalized, this.dimensions);
    return normalized;
  }

  async embedDocuments(texts: readonly string[]): Promise<EmbeddingVector[]> {
    return texts.map((text) => this.vectorFor(text));
  }

  async embedQuery(text: string): Promise<EmbeddingVector> {
    return this.vectorFor(`query: ${text}`);
  }
}
