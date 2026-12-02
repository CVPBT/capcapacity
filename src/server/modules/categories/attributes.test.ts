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

  it("preserva um valor legacy igual ao existente sem aceitar novos inválidos", () => {
    const withOptions = [
      {
        key: "storageType",
        dataType: "STRING" as const,
        isRequired: true,
        validationRules: { options: ["dry", "cold"] },
      },
    ];
    const existingAttributes = { storageType: "legacy" };

    expect(
      validateAttributes(
        withOptions,
        { storageType: "legacy" },
        { existingAttributes },
      ),
    ).toEqual({ storageType: "legacy" });

    expect(() =>
      validateAttributes(
        withOptions,
        { storageType: "outro" },
        { existingAttributes },
      ),
    ).toThrow(AttributeValidationError);
  });
});

describe("validação de atributos condicionais (showWhen)", () => {
  const conditionalDefinitions = [
    {
      key: "storageType",
      dataType: "STRING" as const,
      isRequired: true,
      validationRules: { options: ["Armazém seco", "Paletes", "Contentores"] },
    },
    {
      key: "temperatureControlled",
      dataType: "BOOLEAN" as const,
      isRequired: false,
    },
    {
      key: "temperatureMin",
      dataType: "NUMBER" as const,
      isRequired: true,
      showWhen: { key: "temperatureControlled", equals: true },
    },
    {
      key: "temperatureMax",
      dataType: "NUMBER" as const,
      isRequired: true,
      showWhen: { key: "temperatureControlled", equals: true },
    },
  ];

  it("não exige campos obrigatórios que estão escondidos", () => {
    expect(
      validateAttributes(conditionalDefinitions, {
        storageType: "Armazém seco",
      }),
    ).toEqual({ storageType: "Armazém seco" });

    expect(
      validateAttributes(conditionalDefinitions, {
        storageType: "Armazém seco",
        temperatureControlled: false,
      }),
    ).toEqual({ storageType: "Armazém seco", temperatureControlled: false });
  });

  it("exige os campos obrigatórios quando a condição se cumpre", () => {
    expect(() =>
      validateAttributes(conditionalDefinitions, {
        storageType: "Armazém seco",
        temperatureControlled: true,
      }),
    ).toThrow(AttributeValidationError);

    try {
      validateAttributes(conditionalDefinitions, {
        storageType: "Armazém seco",
        temperatureControlled: true,
      });
    } catch (error) {
      expect((error as AttributeValidationError).fieldErrors).toMatchObject({
        temperatureMin: "Obrigatório",
        temperatureMax: "Obrigatório",
      });
    }
  });

  it("ignora valores inválidos de campos escondidos", () => {
    expect(
      validateAttributes(conditionalDefinitions, {
        storageType: "Armazém seco",
        temperatureControlled: false,
        temperatureMin: "muito frio",
        temperatureMax: "muito quente",
      }),
    ).toEqual({ storageType: "Armazém seco", temperatureControlled: false });
  });

  it("aplica showWhen com uma lista de valores", () => {
    const palletDefinitions = [
      {
        key: "storageType",
        dataType: "STRING" as const,
        isRequired: true,
        validationRules: {
          options: ["Armazém seco", "Paletes", "Contentores"],
        },
      },
      {
        key: "palletCapacity",
        dataType: "INTEGER" as const,
        isRequired: true,
        showWhen: {
          key: "storageType",
          equals: ["Paletes", "Contentores"],
        },
      },
    ];

    expect(
      validateAttributes(palletDefinitions, { storageType: "Armazém seco" }),
    ).toEqual({ storageType: "Armazém seco" });

    expect(() =>
      validateAttributes(palletDefinitions, { storageType: "Paletes" }),
    ).toThrow(AttributeValidationError);

    expect(
      validateAttributes(palletDefinitions, {
        storageType: "Contentores",
        palletCapacity: 120,
      }),
    ).toEqual({ storageType: "Contentores", palletCapacity: 120 });
  });

  it("trata uma condição malformada como sempre visível", () => {
    const malformed = [
      {
        key: "storageType",
        dataType: "STRING" as const,
        isRequired: false,
      },
      {
        key: "extra",
        dataType: "NUMBER" as const,
        isRequired: true,
        showWhen: { key: "storageType" },
      },
    ];

    try {
      validateAttributes(malformed, { storageType: "Paletes" });
      throw new Error("Esperava AttributeValidationError");
    } catch (error) {
      expect(error).toBeInstanceOf(AttributeValidationError);
      expect((error as AttributeValidationError).fieldErrors).toEqual({
        extra: "Obrigatório",
      });
    }
  });

  it("mantém válidos os dados antigos de Armazenagem sem capacityUnit", () => {
    const armazenagemDefinitions = [
      {
        key: "storageType",
        dataType: "STRING" as const,
        isRequired: true,
        validationRules: {
          options: ["Armazém seco", "Temperatura controlada"],
        },
      },
      {
        key: "availableArea",
        dataType: "NUMBER" as const,
        isRequired: true,
      },
      {
        key: "capacityUnit",
        dataType: "STRING" as const,
        isRequired: false,
        validationRules: { options: ["m²", "lugares de palete"] },
      },
    ];

    expect(
      validateAttributes(armazenagemDefinitions, {
        storageType: "Armazém seco",
        availableArea: 1_200,
      }),
    ).toEqual({ storageType: "Armazém seco", availableArea: 1_200 });

    expect(
      validateAttributes(armazenagemDefinitions, {
        storageType: "Armazém seco",
        availableArea: 1_200,
        capacityUnit: "m²",
      }),
    ).toEqual({
      storageType: "Armazém seco",
      availableArea: 1_200,
      capacityUnit: "m²",
    });

    expect(() =>
      validateAttributes(armazenagemDefinitions, {
        storageType: "Armazém seco",
        availableArea: 1_200,
        capacityUnit: "hectares",
      }),
    ).toThrow(AttributeValidationError);
  });
});

describe("validação de atributos condicionais (Armazenagem)", () => {
  const armazenagemDefinitions = [
    {
      key: "storageType",
      dataType: "STRING" as const,
      isRequired: true,
      validationRules: {
        options: [
          "Armazém seco",
          "Temperatura controlada",
          "Paletes",
          "Contentores",
          "Outdoor",
        ],
      },
    },
    {
      key: "availableArea",
      dataType: "NUMBER" as const,
      isRequired: true,
    },
    {
      key: "capacityUnit",
      dataType: "STRING" as const,
      isRequired: false,
      validationRules: { options: ["m²", "lugares de palete"] },
    },
    {
      key: "temperatureControlled",
      dataType: "BOOLEAN" as const,
      isRequired: false,
    },
    {
      key: "temperatureMin",
      dataType: "NUMBER" as const,
      isRequired: true,
      unit: "°C",
      showWhen: { key: "temperatureControlled", equals: true },
    },
    {
      key: "temperatureMax",
      dataType: "NUMBER" as const,
      isRequired: true,
      unit: "°C",
      showWhen: { key: "temperatureControlled", equals: true },
    },
    {
      key: "certifications",
      dataType: "ARRAY" as const,
      isRequired: false,
      validationRules: {
        options: ["ISO 9001", "ISO 22000", "HACCP", "GDP", "IFS", "BRCGS"],
      },
    },
  ];

  it("não exige nem guarda campos escondidos", () => {
    const result = validateAttributes(armazenagemDefinitions, {
      storageType: "Paletes",
      availableArea: 500,
      capacityUnit: "lugares de palete",
      temperatureControlled: false,
      temperatureMin: -30,
      temperatureMax: 40,
      certifications: ["ISO 9001"],
    });

    expect(result).toEqual({
      storageType: "Paletes",
      availableArea: 500,
      capacityUnit: "lugares de palete",
      temperatureControlled: false,
      certifications: ["ISO 9001"],
    });
    expect(result).not.toHaveProperty("temperatureMin");
    expect(result).not.toHaveProperty("temperatureMax");
  });

  it("não exige campos condicionais quando o campo de controlo está ausente", () => {
    expect(
      validateAttributes(armazenagemDefinitions, {
        storageType: "Armazém seco",
        availableArea: 1000,
      }),
    ).toEqual({
      storageType: "Armazém seco",
      availableArea: 1000,
    });
  });

  it("exige e valida os campos condicionais quando ficam visíveis", () => {
    let thrown: unknown;

    try {
      validateAttributes(armazenagemDefinitions, {
        storageType: "Temperatura controlada",
        availableArea: 800,
        temperatureControlled: true,
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(AttributeValidationError);
    expect((thrown as AttributeValidationError).fieldErrors).toEqual({
      temperatureMin: "Obrigatório",
      temperatureMax: "Obrigatório",
    });

    expect(() =>
      validateAttributes(armazenagemDefinitions, {
        storageType: "Temperatura controlada",
        availableArea: 800,
        temperatureControlled: true,
        temperatureMin: "frio",
        temperatureMax: 4,
      }),
    ).toThrow(AttributeValidationError);

    expect(
      validateAttributes(armazenagemDefinitions, {
        storageType: "Temperatura controlada",
        availableArea: 800,
        temperatureControlled: true,
        temperatureMin: -18,
        temperatureMax: 4,
      }),
    ).toEqual({
      storageType: "Temperatura controlada",
      availableArea: 800,
      temperatureControlled: true,
      temperatureMin: -18,
      temperatureMax: 4,
    });
  });

  it("aplica equals em lista", () => {
    const definitions = [
      {
        key: "storageType",
        dataType: "STRING" as const,
        isRequired: true,
        validationRules: {
          options: ["Armazém seco", "Paletes", "Contentores", "Outdoor"],
        },
      },
      {
        key: "palletCount",
        dataType: "INTEGER" as const,
        isRequired: true,
        showWhen: {
          key: "storageType",
          equals: ["Paletes", "Contentores"],
        },
      },
    ];

    expect(
      validateAttributes(definitions, { storageType: "Armazém seco" }),
    ).toEqual({ storageType: "Armazém seco" });

    expect(() =>
      validateAttributes(definitions, { storageType: "Contentores" }),
    ).toThrow(AttributeValidationError);

    expect(
      validateAttributes(definitions, {
        storageType: "Contentores",
        palletCount: 24,
      }),
    ).toEqual({ storageType: "Contentores", palletCount: 24 });
  });

  it("trata showWhen malformado como campo sempre visível", () => {
    const definitions = [
      {
        key: "storageType",
        dataType: "STRING" as const,
        isRequired: true,
      },
      {
        key: "notas",
        dataType: "STRING" as const,
        isRequired: true,
        showWhen: { key: "storageType", equals: [] },
      },
    ];

    expect(() =>
      validateAttributes(definitions, { storageType: "Paletes" }),
    ).toThrow(AttributeValidationError);
  });
});
