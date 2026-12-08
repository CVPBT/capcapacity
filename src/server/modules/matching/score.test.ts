import { describe, expect, it } from "vitest";
import { type ScoringDefinition, scorePair } from "./score";

const definitions: ScoringDefinition[] = [
  {
    key: "productionType",
    name: "Tipo de produção",
    dataType: "STRING",
    isRequired: true,
  },
  {
    key: "materials",
    name: "Materiais",
    dataType: "ARRAY",
    isRequired: true,
  },
  {
    key: "monthlyCapacity",
    name: "Capacidade mensal",
    dataType: "INTEGER",
    isRequired: true,
  },
  {
    key: "certifications",
    name: "Certificações",
    dataType: "ARRAY",
    isRequired: false,
  },
];

describe("scorePair", () => {
  it("dá compatibilidade e cobertura máximas quando tudo coincide", () => {
    const result = scorePair(
      {
        attributes: {
          productionType: "CNC",
          materials: ["aço", "alumínio"],
          monthlyCapacity: 12000,
          certifications: ["ISO 9001"],
        },
      },
      {
        attributes: {
          productionType: "CNC",
          materials: ["aço", "alumínio"],
          monthlyCapacity: 10000,
          certifications: ["ISO 9001"],
        },
      },
      definitions,
    );

    expect(result).not.toBeNull();
    expect(result?.compatibilityScore).toBe(1);
    expect(result?.coverageScore).toBe(1);
    expect(result?.confidenceScore).toBe(1);
    expect(result?.rankingScore).toBe(1);
  });

  it("não penaliza atributos em falta: reduz a cobertura", () => {
    const result = scorePair(
      {
        attributes: {
          productionType: "CNC",
          materials: ["aço"],
          monthlyCapacity: 12000,
        },
      },
      {
        attributes: {
          productionType: "CNC",
          materials: ["aço"],
          monthlyCapacity: 10000,
        },
      },
      definitions,
    );

    expect(result?.compatibilityScore).toBe(1);
    expect(result?.coverageScore).toBeLessThan(1);
    expect(result?.confidenceScore).toBe(result?.coverageScore);
    expect(result?.explanation.factors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: "certifications", status: "unknown" }),
      ]),
    );
  });

  it("exclui candidatos quando um requisito obrigatório falha", () => {
    const result = scorePair(
      {
        attributes: {
          productionType: "CNC",
          materials: ["aço"],
          monthlyCapacity: 1000,
        },
      },
      {
        attributes: {
          productionType: "CNC",
          materials: ["aço"],
          monthlyCapacity: 10000,
        },
      },
      definitions,
    );

    expect(result).toBeNull();
  });

  it("exclui quando falta um material obrigatório", () => {
    const result = scorePair(
      {
        attributes: {
          productionType: "CNC",
          materials: ["aço"],
          monthlyCapacity: 12000,
        },
      },
      {
        attributes: {
          productionType: "CNC",
          materials: ["aço", "alumínio"],
          monthlyCapacity: 10000,
        },
      },
      definitions,
    );

    expect(result).toBeNull();
  });

  it("trata um booleano falso como requisito satisfeito", () => {
    const result = scorePair(
      { attributes: { temperatureControlled: true } },
      { attributes: { temperatureControlled: false } },
      [
        {
          key: "temperatureControlled",
          name: "Temperatura controlada",
          dataType: "BOOLEAN",
          isRequired: true,
        },
      ],
    );

    expect(result?.compatibilityScore).toBe(1);
  });

  it("devolve null quando a categoria não tem atributos", () => {
    const result = scorePair({ attributes: {} }, { attributes: {} }, []);

    expect(result).toBeNull();
  });

  it("devolve null quando nenhum fator é avaliável", () => {
    const result = scorePair(
      { attributes: {} },
      { attributes: {} },
      definitions,
    );

    expect(result).toBeNull();
  });

  it("calcula rankingScore penalizando baixa cobertura", () => {
    const optionalDefinitions: ScoringDefinition[] = [
      {
        key: "productionType",
        name: "Tipo de produção",
        dataType: "STRING",
        isRequired: false,
      },
      {
        key: "materials",
        name: "Materiais",
        dataType: "STRING",
        isRequired: false,
      },
      {
        key: "certifications",
        name: "Certificações",
        dataType: "STRING",
        isRequired: false,
      },
      {
        key: "region",
        name: "Região",
        dataType: "STRING",
        isRequired: false,
      },
    ];

    const result = scorePair(
      { attributes: { productionType: "CNC" } },
      { attributes: { productionType: "CNC" } },
      optionalDefinitions,
    );

    // compatibility 1, coverage 0.25 (1 de 4 fatores conhecidos):
    // 1 * (0.6 + 0.4 * 0.25) = 0.7.
    expect(result?.compatibilityScore).toBe(1);
    expect(result?.coverageScore).toBe(0.25);
    expect(result?.rankingScore).toBe(0.7);
    expect(result?.explanation.rankingScore).toBe(0.7);
  });

  it("usa a região apenas como desempate interno do ranking", () => {
    const offer = {
      attributes: {
        productionType: "CNC",
        materials: ["aço"],
        monthlyCapacity: 12000,
      },
      region: "PT-03",
    };
    const sameRegion = scorePair(
      offer,
      { ...offer, region: "PT-03" },
      definitions,
    );
    const otherRegion = scorePair(
      offer,
      { ...offer, region: "PT-11" },
      definitions,
    );

    expect(sameRegion?.compatibilityScore).toBe(
      otherRegion?.compatibilityScore,
    );
    expect(sameRegion?.rankingScore).toBeCloseTo(
      (otherRegion?.rankingScore ?? 0) + 0.03,
      3,
    );
    expect(sameRegion?.explanation.region).toEqual({
      offerRegion: "PT-03",
      needRegion: "PT-03",
      sameRegion: true,
      bonus: 0.03,
    });
  });
});
