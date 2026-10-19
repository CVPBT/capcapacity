import { describe, expect, it } from "vitest";
import { AttributeValidationError, validateAttributes } from "./attributes";

const definitions = [
  { key: "productionType", dataType: "STRING" as const, isRequired: true },
  { key: "materials", dataType: "ARRAY" as const, isRequired: true },
  {
    key: "monthlyCapacity",
    dataType: "INTEGER" as const,
    isRequired: true,
    validationRules: { min: 1, max: 100_000 },
  },
  { key: "certifications", dataType: "ARRAY" as const, isRequired: false },
];

describe("validação de atributos", () => {
  it("aceita atributos válidos e ignora chaves desconhecidas", () => {
    const result = validateAttributes(definitions, {
      productionType: "CNC",
      materials: ["aluminium", "steel"],
      monthlyCapacity: 12_000,
      certifications: ["ISO 9001"],
      extra: "ignorado",
    });

    expect(result).toEqual({
      productionType: "CNC",
      materials: ["aluminium", "steel"],
      monthlyCapacity: 12_000,
      certifications: ["ISO 9001"],
    });
  });

  it("exige os atributos obrigatórios", () => {
    expect(() => validateAttributes(definitions, {})).toThrow(
      AttributeValidationError,
    );

    try {
      validateAttributes(definitions, {});
    } catch (error) {
      expect((error as AttributeValidationError).fieldErrors).toMatchObject({
        productionType: "Obrigatório",
        materials: "Obrigatório",
        monthlyCapacity: "Obrigatório",
      });
    }
  });

  it("valida tipos", () => {
    expect(() =>
      validateAttributes(definitions, {
        productionType: 123,
        materials: "aço",
        monthlyCapacity: "12000",
      }),
    ).toThrow(AttributeValidationError);
  });

  it("valida inteiros e limites", () => {
    expect(() =>
      validateAttributes(definitions, {
        productionType: "CNC",
        materials: ["steel"],
        monthlyCapacity: 1.5,
      }),
    ).toThrow(AttributeValidationError);

    expect(() =>
      validateAttributes(definitions, {
        productionType: "CNC",
        materials: ["steel"],
        monthlyCapacity: 0,
      }),
    ).toThrow(AttributeValidationError);
  });

  it("valida opções permitidas", () => {
    const withOptions = [
      {
        key: "storageType",
        dataType: "STRING" as const,
        isRequired: true,
        validationRules: { options: ["dry", "cold"] },
      },
    ];

    expect(() =>
      validateAttributes(withOptions, { storageType: "outro" }),
    ).toThrow(AttributeValidationError);

    expect(validateAttributes(withOptions, { storageType: "cold" })).toEqual({
      storageType: "cold",
    });
  });
});
