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
