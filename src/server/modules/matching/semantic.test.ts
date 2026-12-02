import { describe, expect, it } from "vitest";
import {
  blendSemanticScore,
  compareMatchRanking,
  cosineSimilarity,
} from "@/server/modules/matching/semantic";

describe("cosineSimilarity", () => {
  it("devolve 1 para vetores iguais e 0 para ortogonais", () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBe(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
  });

  it("é invariante à escala e devolve null para dimensões diferentes", () => {
    expect(cosineSimilarity([1, 2], [2, 4])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 2], [1])).toBeNull();
    expect(cosineSimilarity([], [])).toBeNull();
    expect(cosineSimilarity([0, 0], [1, 0])).toBeNull();
  });
});

describe("blendSemanticScore", () => {
  it("mistura regra e cosine com peso limitado", () => {
    expect(
      blendSemanticScore({ ruleRanking: 0.8, cosine: 1, weight: 0.15 }),
    ).toBeCloseTo(0.83);
    expect(blendSemanticScore({ ruleRanking: 0.8, cosine: 1, weight: 0 })).toBe(
      0.8,
    );
  });

  it("não penaliza pares sem embedding", () => {
    expect(blendSemanticScore({ ruleRanking: 0.8, cosine: null })).toBe(0.8);
  });

  it("nunca resgata pares sem score de regras", () => {
    expect(
      blendSemanticScore({ ruleRanking: null, cosine: 1, weight: 0.15 }),
    ).toBe(0);
    expect(blendSemanticScore({ ruleRanking: null, cosine: null })).toBe(0);
  });

  it("clampa cosine e peso ao intervalo [0, 1]", () => {
    expect(blendSemanticScore({ ruleRanking: 0.5, cosine: 2, weight: 2 })).toBe(
      1,
    );
    expect(
      blendSemanticScore({ ruleRanking: 0.5, cosine: -1, weight: -1 }),
    ).toBe(0.5);
  });
});

describe("compareMatchRanking", () => {
  const base = {
    rankingScore: 0.9,
    compatibilityScore: 0.9,
    confidenceScore: 0.8,
  };

  it("mantém o score de regras como critério primário", () => {
    const left = { ...base, rankingScore: 0.9, semanticScore: 0 };
    const right = { ...base, rankingScore: 0.8, semanticScore: 1 };

    expect(compareMatchRanking(left, right, true)).toBeLessThan(0);
  });

  it("só usa o cosine em empate exato do rankingScore", () => {
    const left = { ...base, semanticScore: 0.4 };
    const right = { ...base, semanticScore: 0.9 };

    expect(compareMatchRanking(left, right, true)).toBeGreaterThan(0);
    expect(compareMatchRanking(left, right, false)).toBe(0);
  });

  it("trata embeddings em falta como pior desempate", () => {
    const withVector = { ...base, semanticScore: 0.5 };
    const withoutVector = { ...base, semanticScore: null };

    expect(compareMatchRanking(withVector, withoutVector, true)).toBeLessThan(
      0,
    );
  });
});
