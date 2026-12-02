import { describe, expect, it } from "vitest";
import {
  isMissingAttributeValue,
  pickVisibleAttributeValues,
  validateListingForm,
} from "./validation";

const definitions = [
  { key: "productionType", dataType: "STRING", isRequired: true },
  { key: "materials", dataType: "ARRAY", isRequired: true },
  { key: "monthlyCapacity", dataType: "INTEGER", isRequired: true },
  { key: "certifications", dataType: "ARRAY", isRequired: false },
];

describe("validação do formulário de publicação", () => {
  it("não devolve erros com os campos obrigatórios preenchidos", () => {
    const errors = validateListingForm({
      categoryId: "cat-1",
      title: "Capacidade CNC",
      attributes: {
        productionType: "CNC",
        materials: ["steel"],
        monthlyCapacity: 0,
      },
      definitions,
    });

    expect(errors).toEqual({});
  });

  it("marca categoria, título e atributos em falta", () => {
    const errors = validateListingForm({
      categoryId: "",
      title: "ab",
      attributes: { materials: [] },
      definitions,
    });

    expect(errors).toEqual({
      categoryId: "required",
      title: "title",
      "attr-productionType": "required",
      "attr-materials": "required",
      "attr-monthlyCapacity": "required",
    });
  });

  it("ignora atributos opcionais e aceita false como valor", () => {
    const errors = validateListingForm({
      categoryId: "cat-1",
      title: "Capacidade CNC",
      attributes: {
        productionType: "CNC",
        materials: ["steel"],
        monthlyCapacity: 1,
        certifications: [],
        temperatureControlled: false,
      },
      definitions: [
        ...definitions,
        {
          key: "temperatureControlled",
          dataType: "BOOLEAN",
          isRequired: true,
        },
      ],
    });

    expect(errors).toEqual({});
  });

  it("considera vazio apenas null, undefined, string vazia e listas vazias", () => {
    expect(isMissingAttributeValue(undefined)).toBe(true);
    expect(isMissingAttributeValue(null)).toBe(true);
    expect(isMissingAttributeValue("")).toBe(true);
    expect(isMissingAttributeValue([])).toBe(true);
    expect(isMissingAttributeValue(false)).toBe(false);
    expect(isMissingAttributeValue(0)).toBe(false);
    expect(isMissingAttributeValue("CNC")).toBe(false);
  });
});

describe("validação condicional do formulário (Armazenagem)", () => {
  const armazenagemDefinitions = [
    {
      key: "storageType",
      dataType: "STRING",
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
      dataType: "NUMBER",
      isRequired: true,
      validationRules: { min: 1, max: 100_000 },
    },
    {
      key: "capacityUnit",
      dataType: "STRING",
      isRequired: false,
      validationRules: { options: ["m²", "lugares de palete"] },
    },
    {
      key: "temperatureControlled",
      dataType: "BOOLEAN",
      isRequired: false,
    },
    {
      key: "temperatureMin",
      dataType: "NUMBER",
      isRequired: true,
      showWhen: { key: "temperatureControlled", equals: true },
    },
    {
      key: "temperatureMax",
      dataType: "NUMBER",
      isRequired: true,
      showWhen: { key: "temperatureControlled", equals: true },
    },
    {
      key: "certifications",
      dataType: "ARRAY",
      isRequired: false,
      validationRules: {
        options: ["ISO 9001", "ISO 22000", "HACCP", "GDP", "IFS", "BRCGS"],
      },
    },
  ];

  it("não exige campos condicionais escondidos", () => {
    const errors = validateListingForm({
      categoryId: "armazenagem",
      title: "Armazém seco em Braga",
      attributes: {
        storageType: "Armazém seco",
        availableArea: 1_000,
        temperatureControlled: false,
      },
      definitions: armazenagemDefinitions,
    });

    expect(errors).toEqual({});
  });

  it("exige os campos condicionais quando ficam visíveis", () => {
    const errors = validateListingForm({
      categoryId: "armazenagem",
      title: "Câmara frigorífica",
      attributes: {
        storageType: "Temperatura controlada",
        availableArea: 800,
        temperatureControlled: true,
      },
      definitions: armazenagemDefinitions,
    });

    expect(errors).toEqual({
      "attr-temperatureMin": "required",
      "attr-temperatureMax": "required",
    });
  });

  it("esconde campos condicionais quando o controlo está ausente", () => {
    const errors = validateListingForm({
      categoryId: "armazenagem",
      title: "Armazém seco em Braga",
      attributes: {
        storageType: "Armazém seco",
        availableArea: 1_000,
      },
      definitions: armazenagemDefinitions,
    });

    expect(errors).toEqual({});
  });

  it("aplica showWhen com lista de valores", () => {
    const definitions = [
      {
        key: "storageType",
        dataType: "STRING",
        isRequired: true,
      },
      {
        key: "palletCapacity",
        dataType: "INTEGER",
        isRequired: true,
        showWhen: {
          key: "storageType",
          equals: ["Paletes", "Contentores"],
        },
      },
    ];

    expect(
      validateListingForm({
        categoryId: "armazenagem",
        title: "Armazém seco em Braga",
        attributes: { storageType: "Armazém seco" },
        definitions,
      }),
    ).toEqual({});

    expect(
      validateListingForm({
        categoryId: "armazenagem",
        title: "Armazém de paletes",
        attributes: { storageType: "Paletes" },
        definitions,
      }),
    ).toEqual({ "attr-palletCapacity": "required" });
  });

  it("valida opções e limites dos campos visíveis", () => {
    const base = {
      categoryId: "armazenagem",
      title: "Armazém em Braga",
      definitions: armazenagemDefinitions,
    };

    expect(
      validateListingForm({
        ...base,
        attributes: {
          storageType: "Silo",
          availableArea: 1_000,
        },
      }),
    ).toEqual({ "attr-storageType": "option" });

    expect(
      validateListingForm({
        ...base,
        attributes: {
          storageType: "Armazém seco",
          availableArea: 0,
        },
      }),
    ).toEqual({ "attr-availableArea": "range" });

    expect(
      validateListingForm({
        ...base,
        attributes: {
          storageType: "Armazém seco",
          availableArea: 1_000,
          capacityUnit: "hectares",
        },
      }),
    ).toEqual({ "attr-capacityUnit": "option" });

    expect(
      validateListingForm({
        ...base,
        attributes: {
          storageType: "Armazém seco",
          availableArea: 1_000,
          certifications: ["ISO 9001", "Certificação inventada"],
        },
      }),
    ).toEqual({ "attr-certifications": "option" });
  });

  it("não valida valores inválidos de campos escondidos", () => {
    const errors = validateListingForm({
      categoryId: "armazenagem",
      title: "Armazém seco em Braga",
      attributes: {
        storageType: "Armazém seco",
        availableArea: 1_000,
        temperatureControlled: false,
        temperatureMin: "muito frio",
        temperatureMax: "muito quente",
      },
      definitions: armazenagemDefinitions,
    });

    expect(errors).toEqual({});
  });
});

describe("valores legacy fora das opções", () => {
  const definitions = [
    {
      key: "storageType",
      dataType: "STRING",
      isRequired: true,
      validationRules: {
        options: ["Armazém seco", "Temperatura controlada"],
      },
    },
  ];

  it("rejeita um valor novo fora das opções", () => {
    const errors = validateListingForm({
      categoryId: "cat",
      title: "Armazém",
      attributes: { storageType: "Câmara frigorífica" },
      definitions,
    });

    expect(errors["attr-storageType"]).toBe("option");
  });

  it("aceita o mesmo valor legacy que já estava guardado", () => {
    const errors = validateListingForm({
      categoryId: "cat",
      title: "Armazém",
      attributes: { storageType: "Câmara frigorífica" },
      definitions,
      existingAttributes: { storageType: "Câmara frigorífica" },
    });

    expect(errors["attr-storageType"]).toBeUndefined();
  });

  it("volta a rejeitar se o valor legacy for alterado para outro inválido", () => {
    const errors = validateListingForm({
      categoryId: "cat",
      title: "Armazém",
      attributes: { storageType: "Armazém refrigerado" },
      definitions,
      existingAttributes: { storageType: "Câmara frigorífica" },
    });

    expect(errors["attr-storageType"]).toBe("option");
  });
});

describe("pickVisibleAttributeValues", () => {
  const definitions = [
    { key: "storageType", dataType: "STRING", isRequired: true },
    {
      key: "temperatureControlled",
      dataType: "BOOLEAN",
      isRequired: false,
    },
    {
      key: "temperatureMin",
      dataType: "NUMBER",
      isRequired: true,
      showWhen: { key: "temperatureControlled", equals: true },
    },
  ];

  it("remove campos escondidos e mantém os restantes", () => {
    expect(
      pickVisibleAttributeValues({
        definitions,
        attributes: {
          storageType: "Armazém seco",
          temperatureControlled: false,
          temperatureMin: -18,
          extra: "mantém",
        },
      }),
    ).toEqual({
      storageType: "Armazém seco",
      temperatureControlled: false,
      extra: "mantém",
    });
  });

  it("mantém os campos visíveis", () => {
    expect(
      pickVisibleAttributeValues({
        definitions,
        attributes: {
          storageType: "Temperatura controlada",
          temperatureControlled: true,
          temperatureMin: -18,
        },
      }),
    ).toEqual({
      storageType: "Temperatura controlada",
      temperatureControlled: true,
      temperatureMin: -18,
    });
  });

  it("devolve uma cópia quando não há campos escondidos", () => {
    const attributes = { storageType: "Armazém seco" };
    const picked = pickVisibleAttributeValues({ definitions, attributes });

    expect(picked).toEqual(attributes);
    expect(picked).not.toBe(attributes);
  });
});
