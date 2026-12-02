import { describe, expect, it } from "vitest";
import {
  attributeDefinitionInputSchema,
  categoryInputSchema,
  normalizeAttributeKey,
  normalizeCategorySlug,
} from "./validation";

describe("normalização do catálogo", () => {
  it("normaliza slugs com acentos e espaços", () => {
    expect(normalizeCategorySlug(" Produção CNC ")).toBe("producao-cnc");
    expect(normalizeCategorySlug("Armazenagem & Logística")).toBe(
      "armazenagem-logistica",
    );
    expect(normalizeCategorySlug("!!!")).toBe("");
  });

  it("normaliza chaves de atributos para camelCase", () => {
    expect(normalizeAttributeKey("Tipo de produção")).toBe("tipoDeProducao");
    expect(normalizeAttributeKey("monthly_capacity")).toBe("monthlyCapacity");
    expect(normalizeAttributeKey("Monthly Capacity")).toBe("monthlyCapacity");
    expect(normalizeAttributeKey("!!!")).toBe("");
  });

  it("rejeita slugs e chaves que ficam vazios", () => {
    expect(
      categoryInputSchema.safeParse({
        name: "Categoria",
        slug: "!!!",
        description: "",
      }).success,
    ).toBe(false);

    expect(
      attributeDefinitionInputSchema.safeParse({
        name: "Atributo",
        key: "!!!",
        dataType: "STRING",
      }).success,
    ).toBe(false);
  });
});

describe("validação de categorias e atributos", () => {
  it("normaliza a entrada de categoria", () => {
    const parsed = categoryInputSchema.parse({
      name: "  Produção CNC ",
      slug: "Produção CNC",
      description: "  ",
    });

    expect(parsed).toEqual({
      name: "Produção CNC",
      slug: "producao-cnc",
      description: null,
    });
  });

  it("normaliza a chave e os valores por omissão do atributo", () => {
    const parsed = attributeDefinitionInputSchema.parse({
      name: "Capacidade mensal",
      key: "Monthly Capacity",
      dataType: "INTEGER",
      unit: " ",
      validationRules: { min: 1, max: 1000 },
    });

    expect(parsed.key).toBe("monthlyCapacity");
    expect(parsed.unit).toBeNull();
    expect(parsed.isRequired).toBe(false);
    expect(parsed.isFilterable).toBe(false);
    expect(parsed.validationRules).toEqual({ min: 1, max: 1000 });
  });

  it("rejeita regras incoerentes", () => {
    expect(
      attributeDefinitionInputSchema.safeParse({
        name: "Capacidade",
        key: "capacity",
        dataType: "INTEGER",
        validationRules: { min: 10, max: 1 },
      }).success,
    ).toBe(false);

    expect(
      attributeDefinitionInputSchema.safeParse({
        name: "Texto",
        key: "text",
        dataType: "STRING",
        validationRules: { minLength: 10, maxLength: 2 },
      }).success,
    ).toBe(false);
  });

  it("rejeita regras incompatíveis com o tipo de dados", () => {
    expect(
      attributeDefinitionInputSchema.safeParse({
        name: "Número",
        key: "number",
        dataType: "NUMBER",
        validationRules: { options: ["a", "b"] },
      }).success,
    ).toBe(false);

    expect(
      attributeDefinitionInputSchema.safeParse({
        name: "Texto",
        key: "text",
        dataType: "STRING",
        validationRules: { min: 1 },
      }).success,
    ).toBe(false);

    expect(
      attributeDefinitionInputSchema.safeParse({
        name: "Lista",
        key: "list",
        dataType: "ARRAY",
        validationRules: { minLength: 1 },
      }).success,
    ).toBe(false);
  });

  it("rejeita chaves de regras desconhecidas", () => {
    expect(
      attributeDefinitionInputSchema.safeParse({
        name: "Capacidade",
        key: "capacity",
        dataType: "INTEGER",
        validationRules: { min: 1, unexpected: true },
      }).success,
    ).toBe(false);
  });
});

describe("apresentação configurável dos atributos", () => {
  it("normaliza group, labels, ajuda, placeholder e sortOrder", () => {
    const parsed = attributeDefinitionInputSchema.parse({
      name: "Capacidade",
      key: "availableArea",
      dataType: "NUMBER",
      group: "  capacidade ",
      sortOrder: 20,
      offerLabel: " Capacidade disponível ",
      needLabel: "   ",
      helpText: " Indica o número e escolhe a unidade ao lado. ",
      placeholder: " Ex.: 500 ",
    });

    expect(parsed.group).toBe("capacidade");
    expect(parsed.sortOrder).toBe(20);
    expect(parsed.offerLabel).toBe("Capacidade disponível");
    expect(parsed.needLabel).toBeNull();
    expect(parsed.helpText).toBe(
      "Indica o número e escolhe a unidade ao lado.",
    );
    expect(parsed.placeholder).toBe("Ex.: 500");
  });

  it("aplica os valores por omissão dos novos campos", () => {
    const parsed = attributeDefinitionInputSchema.parse({
      name: "Tipo de armazenagem",
      key: "storageType",
      dataType: "STRING",
    });

    expect(parsed.group).toBeNull();
    expect(parsed.sortOrder).toBe(0);
    expect(parsed.offerLabel).toBeNull();
    expect(parsed.needLabel).toBeNull();
    expect(parsed.helpText).toBeNull();
    expect(parsed.placeholder).toBeNull();
    expect(parsed.showWhen).toBeNull();
  });

  it("aceita showWhen com valor primitivo e com lista", () => {
    const primitive = attributeDefinitionInputSchema.parse({
      name: "Temperatura mínima",
      key: "temperatureMin",
      dataType: "NUMBER",
      showWhen: { key: "temperatureControlled", equals: true },
    });

    expect(primitive.showWhen).toEqual({
      key: "temperatureControlled",
      equals: true,
    });

    const list = attributeDefinitionInputSchema.parse({
      name: "Capacidade em paletes",
      key: "palletCapacity",
      dataType: "INTEGER",
      showWhen: {
        key: "storageType",
        equals: ["Paletes", "Contentores"],
      },
    });

    expect(list.showWhen).toEqual({
      key: "storageType",
      equals: ["Paletes", "Contentores"],
    });
  });

  it("rejeita showWhen com forma inválida", () => {
    const invalidConditions = [
      {},
      { key: "", equals: true },
      { key: "temperatureControlled" },
      { key: "temperatureControlled", equals: null },
      { key: "temperatureControlled", equals: [] },
      { key: "temperatureControlled", equals: [true, null] },
      { key: "temperatureControlled", equals: { value: true } },
    ];

    for (const showWhen of invalidConditions) {
      expect(
        attributeDefinitionInputSchema.safeParse({
          name: "Temperatura mínima",
          key: "temperatureMin",
          dataType: "NUMBER",
          showWhen,
        }).success,
      ).toBe(false);
    }
  });

  it("rejeita textos excessivamente longos e sortOrder inválido", () => {
    const base = {
      name: "Capacidade",
      key: "availableArea",
      dataType: "NUMBER",
    };

    expect(
      attributeDefinitionInputSchema.safeParse({
        ...base,
        group: "g".repeat(400),
      }).success,
    ).toBe(false);
    expect(
      attributeDefinitionInputSchema.safeParse({
        ...base,
        offerLabel: "l".repeat(400),
      }).success,
    ).toBe(false);
    expect(
      attributeDefinitionInputSchema.safeParse({
        ...base,
        needLabel: "l".repeat(400),
      }).success,
    ).toBe(false);
    expect(
      attributeDefinitionInputSchema.safeParse({
        ...base,
        helpText: "h".repeat(1_000),
      }).success,
    ).toBe(false);
    expect(
      attributeDefinitionInputSchema.safeParse({
        ...base,
        placeholder: "p".repeat(400),
      }).success,
    ).toBe(false);
    expect(
      attributeDefinitionInputSchema.safeParse({
        ...base,
        sortOrder: 1.5,
      }).success,
    ).toBe(false);
    expect(
      attributeDefinitionInputSchema.safeParse({
        ...base,
        sortOrder: 10_001,
      }).success,
    ).toBe(false);
  });
});

describe("apresentação configurável dos atributos", () => {
  it("normaliza textos e mantém os labels por kind", () => {
    const parsed = attributeDefinitionInputSchema.parse({
      name: "Capacidade",
      key: "availableArea",
      dataType: "NUMBER",
      unit: " m² ",
      group: " capacidade ",
      helpText: "  Indica o número e escolhe a unidade ao lado.  ",
      placeholder: "  Ex.: 500  ",
      sortOrder: 20,
      offerLabel: "  Capacidade disponível  ",
      needLabel: "  Capacidade necessária  ",
    });

    expect(parsed.group).toBe("capacidade");
    expect(parsed.helpText).toBe(
      "Indica o número e escolhe a unidade ao lado.",
    );
    expect(parsed.placeholder).toBe("Ex.: 500");
    expect(parsed.sortOrder).toBe(20);
    expect(parsed.offerLabel).toBe("Capacidade disponível");
    expect(parsed.needLabel).toBe("Capacidade necessária");
    expect(parsed.unit).toBe("m²");
  });

  it("aplica omissões compatíveis com definições antigas", () => {
    const parsed = attributeDefinitionInputSchema.parse({
      name: "Tipo de armazenagem",
      key: "storageType",
      dataType: "STRING",
    });

    expect(parsed.group).toBeNull();
    expect(parsed.helpText).toBeNull();
    expect(parsed.placeholder).toBeNull();
    expect(parsed.sortOrder).toBe(0);
    expect(parsed.showWhen).toBeNull();
    expect(parsed.offerLabel).toBeNull();
    expect(parsed.needLabel).toBeNull();
  });

  it("aceita showWhen com valor único ou lista de valores", () => {
    const single = attributeDefinitionInputSchema.parse({
      name: "Temperatura mínima",
      key: "temperatureMin",
      dataType: "NUMBER",
      showWhen: { key: "temperatureControlled", equals: true },
    });

    expect(single.showWhen).toEqual({
      key: "temperatureControlled",
      equals: true,
    });

    const list = attributeDefinitionInputSchema.parse({
      name: "Capacidade em paletes",
      key: "palletCount",
      dataType: "INTEGER",
      showWhen: {
        key: "storageType",
        equals: ["Paletes", "Contentores"],
      },
    });

    expect(list.showWhen).toEqual({
      key: "storageType",
      equals: ["Paletes", "Contentores"],
    });
  });

  it("normaliza a key do showWhen", () => {
    const parsed = attributeDefinitionInputSchema.parse({
      name: "Temperatura máxima",
      key: "temperatureMax",
      dataType: "NUMBER",
      showWhen: { key: "  temperatureControlled  ", equals: true },
    });

    expect(parsed.showWhen?.key).toBe("temperatureControlled");
  });

  it("rejeita showWhen malformado", () => {
    const base = {
      name: "Temperatura mínima",
      key: "temperatureMin",
      dataType: "NUMBER" as const,
    };
    const invalidConditions = [
      {},
      { key: "" },
      { key: "temperatureControlled" },
      { key: "temperatureControlled", equals: null },
      { key: "temperatureControlled", equals: [] },
      { key: "temperatureControlled", equals: ["true", null] },
      { key: "temperatureControlled", equals: { value: true } },
      {
        key: "temperatureControlled",
        equals: true,
        unexpected: "campo extra",
      },
    ];

    for (const showWhen of invalidConditions) {
      expect(
        attributeDefinitionInputSchema.safeParse({ ...base, showWhen }).success,
      ).toBe(false);
    }
  });

  it("rejeita textos acima dos limites", () => {
    const base = {
      name: "Capacidade",
      key: "availableArea",
      dataType: "NUMBER" as const,
    };

    expect(
      attributeDefinitionInputSchema.safeParse({
        ...base,
        group: "g".repeat(61),
      }).success,
    ).toBe(false);
    expect(
      attributeDefinitionInputSchema.safeParse({
        ...base,
        helpText: "h".repeat(301),
      }).success,
    ).toBe(false);
    expect(
      attributeDefinitionInputSchema.safeParse({
        ...base,
        placeholder: "p".repeat(161),
      }).success,
    ).toBe(false);
    expect(
      attributeDefinitionInputSchema.safeParse({
        ...base,
        offerLabel: "o".repeat(121),
      }).success,
    ).toBe(false);
    expect(
      attributeDefinitionInputSchema.safeParse({
        ...base,
        needLabel: "n".repeat(121),
      }).success,
    ).toBe(false);
  });

  it("exige sortOrder inteiro", () => {
    const base = {
      name: "Capacidade",
      key: "availableArea",
      dataType: "NUMBER" as const,
    };

    expect(
      attributeDefinitionInputSchema.safeParse({ ...base, sortOrder: 1.5 })
        .success,
    ).toBe(false);
    expect(
      attributeDefinitionInputSchema.safeParse({ ...base, sortOrder: 10 })
        .success,
    ).toBe(true);
  });
});
