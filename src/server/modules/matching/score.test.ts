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

  it("devolve zeros quando a categoria não tem atributos", () => {
    const result = scorePair({ attributes: {} }, { attributes: {} }, []);

    expect(result).toMatchObject({
      compatibilityScore: 0,
      coverageScore: 0,
      confidenceScore: 0,
    });
    expect(result?.explanation.factors).toEqual([]);
  });
});
