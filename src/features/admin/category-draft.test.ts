import { describe, expect, it } from "vitest";
import {
  type AttributeDefinitionLike,
  type AttributeDraft,
  type AttributeReference,
  attributeDraftFromDefinition,
  attributeReferenceFromDefinition,
  attributeReferenceFromDraft,
  buildAttributePayload,
  buildCategoryPayload,
  buildShowWhen,
  buildValidationRules,
  collectGroupSuggestions,
  createAttributeDraft,
  createOptionDraft,
  findShowWhenReference,
  groupAttributes,
  nextAttributeSortOrder,
  readShowWhen,
  readValidationRules,
  sortAttributes,
  validateAttributeDraft,
  validateCategoryDraft,
} from "./category-draft";

function makeDraft(overrides: Partial<AttributeDraft> = {}): AttributeDraft {
  return {
    ...createAttributeDraft({ id: "attribute-1", sortOrder: 0 }),
    name: "Atributo",
    key: "atributo",
    keyTouched: true,
    ...overrides,
  };
}

const storageType: AttributeReference = {
  id: "storage-type",
  name: "Tipo de armazenagem",
  key: "storageType",
  dataType: "STRING",
  options: ["Paletes", "Contentores"],
};

const temperatureControlled: AttributeReference = {
  id: "temperature-controlled",
  name: "Temperatura controlada",
  key: "temperatureControlled",
  dataType: "BOOLEAN",
  options: [],
};

describe("leitura defensiva do JSON guardado", () => {
  it("ignora regras desconhecidas e com tipos inválidos", () => {
    expect(readValidationRules(null)).toEqual({});
    expect(readValidationRules("{}")).toEqual({});
    expect(
      readValidationRules({
        min: 1,
        max: "10",
        minLength: 2,
        maxLength: Number.NaN,
        options: ["A", 2, true, null, { value: "B" }],
        unexpected: true,
      }),
    ).toEqual({
      min: 1,
      minLength: 2,
      options: ["A", 2, true],
    });
  });

  it("lê condições de visibilidade com valor único ou lista", () => {
    expect(readShowWhen({ key: " storageType ", equals: "Paletes" })).toEqual({
      key: "storageType",
      equals: "Paletes",
    });
    expect(
      readShowWhen({ key: "storageType", equals: ["Paletes", "Contentores"] }),
    ).toEqual({
      key: "storageType",
      equals: ["Paletes", "Contentores"],
    });
    expect(readShowWhen({ key: "", equals: true })).toBeNull();
    expect(readShowWhen({ key: "storageType", equals: [] })).toBeNull();
    expect(readShowWhen({ key: "storageType", equals: null })).toBeNull();
  });

  it("preenche o rascunho a partir de uma definição guardada", () => {
    const definition: AttributeDefinitionLike = {
      id: "definition",
      name: "Capacidade em paletes",
      key: "palletCapacity",
      dataType: "INTEGER",
      unit: "paletes",
      isRequired: true,
      isFilterable: true,
      validationRules: { min: 1, max: 500 },
      group: "capacidade",
      helpText: "Indica o número de paletes.",
      placeholder: "Ex.: 100",
      sortOrder: 20,
      showWhen: { key: "storageType", equals: ["Paletes", "Contentores"] },
      offerLabel: "Capacidade disponível",
      needLabel: "Capacidade necessária",
    };

    const draft = attributeDraftFromDefinition(definition);

    expect(draft).toMatchObject({
      localId: "definition",
      name: "Capacidade em paletes",
      key: "palletCapacity",
      keyTouched: true,
      dataType: "INTEGER",
      unit: "paletes",
      group: "capacidade",
      sortOrder: "20",
      isRequired: true,
      isFilterable: true,
      min: "1",
      max: "500",
      showWhenEnabled: true,
      showWhenKey: "storageType",
      showWhenValue: "Paletes",
    });
  });

  it("preserva listas de valores legadas até a condição ser alterada", () => {
    const draft = attributeDraftFromDefinition({
      id: "definition",
      name: "Capacidade em paletes",
      key: "palletCapacity",
      dataType: "INTEGER",
      unit: null,
      isRequired: false,
      isFilterable: false,
      validationRules: null,
      group: null,
      helpText: null,
      placeholder: null,
      sortOrder: 0,
      showWhen: {
        key: "storageType",
        equals: ["Paletes", "Contentores"],
      },
      offerLabel: null,
      needLabel: null,
    });

    expect(buildShowWhen(draft, [storageType])).toEqual({
      key: "storageType",
      equals: ["Paletes", "Contentores"],
    });

    expect(
      buildShowWhen({ ...draft, showWhenValue: "Contentores" }, [storageType]),
    ).toEqual({
      key: "storageType",
      equals: "Contentores",
    });
  });

  it("tolera regras e condições malformadas em definições antigas", () => {
    const draft = attributeDraftFromDefinition({
      id: "definition",
      name: "Atributo antigo",
      key: "oldAttribute",
      dataType: "DESCONHECIDO",
      unit: null,
      isRequired: false,
      isFilterable: false,
      validationRules: { min: "um" },
      group: null,
      helpText: null,
      placeholder: null,
      sortOrder: 0,
      showWhen: { equals: true },
      offerLabel: null,
      needLabel: null,
    });

    expect(draft.dataType).toBe("STRING");
    expect(draft.min).toBe("");
    expect(draft.showWhenEnabled).toBe(false);
  });
});

describe("construção dos payloads da API", () => {
  it("normaliza os dados da categoria e os campos opcionais", () => {
    expect(
      buildCategoryPayload({
        name: "  Produção CNC ",
        slug: "Produção CNC",
        description: "  ",
      }),
    ).toEqual({
      name: "Produção CNC",
      slug: "producao-cnc",
      description: null,
    });
  });

  it("constrói regras de texto e opções sem linhas vazias", () => {
    const draft = makeDraft({
      name: "  Tipo de armazenagem ",
      key: "Tipo de armazenagem",
      dataType: "STRING",
      unit: " ",
      group: "  ",
      minLength: "2",
      maxLength: "40",
      options: [
        createOptionDraft(" Paletes "),
        createOptionDraft(""),
        createOptionDraft("Contentores"),
      ],
      offerLabel: " ",
      needLabel: "Armazenagem necessária",
      helpText: " Escolhe uma opção. ",
      placeholder: " Paletes ",
      sortOrder: "10",
    });

    expect(buildAttributePayload(draft)).toEqual({
      name: "Tipo de armazenagem",
      key: "tipoDeArmazenagem",
      dataType: "STRING",
      unit: null,
      isRequired: false,
      isFilterable: false,
      validationRules: {
        minLength: 2,
        maxLength: 40,
        options: ["Paletes", "Contentores"],
      },
      group: null,
      helpText: "Escolhe uma opção.",
      placeholder: "Paletes",
      sortOrder: 10,
      showWhen: null,
      offerLabel: null,
      needLabel: "Armazenagem necessária",
    });
  });

  it("só inclui regras compatíveis com o tipo de dados", () => {
    expect(
      buildValidationRules(
        makeDraft({ dataType: "NUMBER", min: "1", max: "100" }),
      ),
    ).toEqual({ min: 1, max: 100 });

    expect(
      buildValidationRules(
        makeDraft({
          dataType: "ARRAY",
          options: [createOptionDraft("A"), createOptionDraft("B")],
        }),
      ),
    ).toEqual({ options: ["A", "B"] });

    expect(
      buildValidationRules(
        makeDraft({
          dataType: "BOOLEAN",
          min: "1",
          max: "2",
          options: [createOptionDraft("A")],
        }),
      ),
    ).toBeNull();

    expect(
      buildValidationRules(
        makeDraft({
          dataType: "STRING",
          min: "1",
          max: "2",
          minLength: "0",
          maxLength: "0",
        }),
      ),
    ).toEqual({ minLength: 0, maxLength: 0 });
  });

  it("converte o valor esperado para o tipo do atributo referenciado", () => {
    expect(
      buildShowWhen(
        makeDraft({
          showWhenEnabled: true,
          showWhenKey: "temperatureControlled",
          showWhenValue: "true",
        }),
        [temperatureControlled],
      ),
    ).toEqual({ key: "temperatureControlled", equals: true });

    expect(
      buildShowWhen(
        makeDraft({
          showWhenEnabled: true,
          showWhenKey: "storageType",
          showWhenValue: "Paletes",
        }),
        [storageType],
      ),
    ).toEqual({ key: "storageType", equals: "Paletes" });

    const capacity: AttributeReference = {
      name: "Capacidade",
      key: "capacity",
      dataType: "NUMBER",
      options: [],
    };

    expect(
      buildShowWhen(
        makeDraft({
          showWhenEnabled: true,
          showWhenKey: "capacity",
          showWhenValue: "12.5",
        }),
        [capacity],
      ),
    ).toEqual({ key: "capacity", equals: 12.5 });

    expect(
      buildShowWhen(
        makeDraft({
          showWhenEnabled: true,
          showWhenKey: "capacity",
          showWhenValue: "muito",
        }),
        [capacity],
      ),
    ).toBeNull();
  });

  it("encontra referências e expõe as opções da definição", () => {
    expect(findShowWhenReference("storageType", [storageType])?.name).toBe(
      "Tipo de armazenagem",
    );

    const definition: AttributeDefinitionLike = {
      id: "definition",
      name: "Tipo",
      key: "storageType",
      dataType: "STRING",
      unit: null,
      isRequired: false,
      isFilterable: false,
      validationRules: { options: ["A", 1] },
      group: null,
      helpText: null,
      placeholder: null,
      sortOrder: 0,
      showWhen: null,
      offerLabel: null,
      needLabel: null,
    };

    expect(attributeReferenceFromDefinition(definition)).toMatchObject({
      key: "storageType",
      options: ["A", "1"],
    });
  });

  it("constrói a referência de um rascunho com a chave normalizada", () => {
    expect(
      attributeReferenceFromDraft(
        makeDraft({
          name: " ",
          key: "Tipo de Produção",
          options: [createOptionDraft("A"), createOptionDraft("")],
        }),
      ),
    ).toMatchObject({
      key: "tipoDeProducao",
      name: "Tipo de Produção",
      options: ["A"],
    });
  });
});

describe("validação de rascunhos de atributos", () => {
  it("exige nome, chave válida e única", () => {
    expect(
      validateAttributeDraft(makeDraft({ name: " ", key: "" })).map(
        (issue) => issue.code,
      ),
    ).toEqual(["attributeNameTooShort", "attributeKeyRequired"]);

    expect(
      validateAttributeDraft(makeDraft({ key: "123 chave" })).map(
        (issue) => issue.code,
      ),
    ).toContain("attributeKeyInvalid");

    expect(
      validateAttributeDraft(makeDraft({ key: "Tipo de Produção" }), [
        attributeReferenceFromDraft(makeDraft({ key: "tipoDeProducao" })),
      ]).map((issue) => issue.code),
    ).toContain("attributeKeyDuplicate");
  });

  it("valida ordem de regras numéricas e de comprimento", () => {
    expect(
      validateAttributeDraft(
        makeDraft({ dataType: "NUMBER", min: "10", max: "1" }),
      ).map((issue) => issue.code),
    ).toContain("minMaxOrder");

    expect(
      validateAttributeDraft(
        makeDraft({ dataType: "STRING", minLength: "10", maxLength: "2" }),
      ).map((issue) => issue.code),
    ).toContain("lengthOrder");

    expect(
      validateAttributeDraft(
        makeDraft({ dataType: "STRING", minLength: "1.5" }),
      ).map((issue) => issue.code),
    ).toContain("lengthInvalid");

    expect(
      validateAttributeDraft(
        makeDraft({ dataType: "NUMBER", min: "muito" }),
      ).map((issue) => issue.code),
    ).toContain("numberInvalid");
  });

  it("rejeita opções vazias e ordens inválidas", () => {
    expect(
      validateAttributeDraft(
        makeDraft({
          dataType: "ARRAY",
          options: [createOptionDraft("A"), createOptionDraft("  ")],
        }),
      ).map((issue) => issue.code),
    ).toContain("optionValueRequired");

    expect(
      validateAttributeDraft(makeDraft({ sortOrder: "1.5" })).map(
        (issue) => issue.code,
      ),
    ).toContain("sortOrderInvalid");
  });

  it("valida a condição de visibilidade contra os irmãos recebidos", () => {
    expect(
      validateAttributeDraft(
        makeDraft({
          key: "temperatureMin",
          showWhenEnabled: true,
          showWhenKey: "",
          showWhenValue: "",
        }),
        [temperatureControlled],
      ).map((issue) => issue.code),
    ).toContain("showWhenKeyRequired");

    expect(
      validateAttributeDraft(
        makeDraft({
          key: "temperatureMin",
          showWhenEnabled: true,
          showWhenKey: "missingKey",
          showWhenValue: "true",
        }),
        [temperatureControlled],
      ).map((issue) => issue.code),
    ).toContain("showWhenKeyNotFound");

    expect(
      validateAttributeDraft(
        makeDraft({
          key: "temperatureMin",
          showWhenEnabled: true,
          showWhenKey: "temperatureMin",
          showWhenValue: "true",
        }),
        [temperatureControlled],
      ).map((issue) => issue.code),
    ).toContain("showWhenSelf");

    expect(
      validateAttributeDraft(
        makeDraft({
          key: "temperatureMin",
          showWhenEnabled: true,
          showWhenKey: "temperatureControlled",
          showWhenValue: "",
        }),
        [temperatureControlled],
      ).map((issue) => issue.code),
    ).toContain("showWhenValueRequired");

    expect(
      validateAttributeDraft(
        makeDraft({
          key: "temperatureMin",
          showWhenEnabled: true,
          showWhenKey: "temperatureControlled",
          showWhenValue: "talvez",
        }),
        [temperatureControlled],
      ).map((issue) => issue.code),
    ).toContain("showWhenValueInvalid");
  });

  it("aceita um rascunho completo", () => {
    expect(
      validateAttributeDraft(
        makeDraft({
          name: "Temperatura mínima",
          key: "temperatureMin",
          dataType: "NUMBER",
          min: "1",
          max: "10",
          showWhenEnabled: true,
          showWhenKey: "temperatureControlled",
          showWhenValue: "true",
        }),
        [temperatureControlled],
      ),
    ).toEqual([]);
  });
});

describe("validação do rascunho completo da categoria", () => {
  it("valida os atributos apenas contra os anteriores", () => {
    const first = makeDraft({
      localId: "first",
      name: "Primeiro",
      key: "primeiro",
      showWhenEnabled: true,
      showWhenKey: "segundo",
      showWhenValue: "x",
    });
    const second = makeDraft({
      localId: "second",
      name: "Segundo",
      key: "segundo",
      showWhenEnabled: true,
      showWhenKey: "primeiro",
      showWhenValue: "x",
    });

    const result = validateCategoryDraft({
      name: "Categoria",
      slug: "Categoria",
      attributes: [first, second],
    });

    expect(result.categoryIssues).toEqual([]);
    expect(result.attributeIssues.first?.map((issue) => issue.code)).toContain(
      "showWhenKeyNotFound",
    );
    expect(result.attributeIssues.second).toBeUndefined();
  });

  it("assinala chaves duplicadas no segundo atributo", () => {
    const result = validateCategoryDraft({
      name: "Categoria",
      slug: "categoria",
      attributes: [
        makeDraft({ localId: "a", name: "Alpha", key: "sameKey" }),
        makeDraft({ localId: "b", name: "Beta", key: "sameKey" }),
      ],
    });

    expect(result.attributeIssues.a).toBeUndefined();
    expect(result.attributeIssues.b?.map((issue) => issue.code)).toContain(
      "attributeKeyDuplicate",
    );
  });

  it("exige nome e slug válidos na categoria", () => {
    const result = validateCategoryDraft({
      name: " ",
      slug: "!!!",
      attributes: [],
    });

    expect(result.hasErrors).toBe(true);
    expect(result.categoryIssues.map((issue) => issue.code)).toEqual([
      "nameTooShort",
      "slugRequired",
    ]);
  });
});

describe("ordenação e agrupamento de atributos", () => {
  it("ordena por sortOrder e nome sem alterar o array original", () => {
    const attributes = [
      { id: "b", name: "Beta", sortOrder: 20 },
      { id: "z", name: "Zulu", sortOrder: 5 },
      { id: "a", name: "Alpha", sortOrder: 5 },
    ];
    const sorted = sortAttributes(attributes);

    expect(sorted.map((attribute) => attribute.id)).toEqual(["a", "z", "b"]);
    expect(attributes.map((attribute) => attribute.id)).toEqual([
      "b",
      "z",
      "a",
    ]);
  });

  it("ordena por sortOrder e nome e agrupa pelo grupo", () => {
    const grouped = groupAttributes([
      { id: "b", name: "Beta", group: "Comercial", sortOrder: 20 },
      { id: "z", name: "Zulu", group: null, sortOrder: 5 },
      { id: "a", name: "Alpha", group: null, sortOrder: 5 },
      { id: "c", name: "Capacidade", group: "Capacidade", sortOrder: 10 },
    ]);

    expect(grouped.map((entry) => entry.group)).toEqual([
      null,
      "Capacidade",
      "Comercial",
    ]);
    expect(grouped[0]?.attributes.map((entry) => entry.name)).toEqual([
      "Alpha",
      "Zulu",
    ]);
  });

  it("calcula a próxima ordem e sugere grupos existentes", () => {
    expect(nextAttributeSortOrder([])).toBe(10);
    expect(
      nextAttributeSortOrder([
        { sortOrder: "0" },
        { sortOrder: "25" },
        { sortOrder: "inválido" },
      ]),
    ).toBe(35);

    expect(
      collectGroupSuggestions([
        { group: "Comercial" },
        { group: " Capacidade " },
        { group: null },
        { group: "" },
        { group: "Comercial" },
      ]),
    ).toEqual(["Capacidade", "Comercial"]);
  });
});
