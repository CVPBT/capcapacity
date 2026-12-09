import { describe, expect, it } from "vitest";
import {
  normalizeAttributeKey,
  normalizeCategorySlug,
} from "./category-naming";

describe("normalização de nomes do catálogo", () => {
  it("normaliza slugs com acentos, espaços e símbolos", () => {
    expect(normalizeCategorySlug(" Produção CNC ")).toBe("producao-cnc");
    expect(normalizeCategorySlug("Armazenagem & Logística")).toBe(
      "armazenagem-logistica",
    );
    expect(normalizeCategorySlug("Tipo__de---Produção")).toBe(
      "tipo-de-producao",
    );
    expect(normalizeCategorySlug("!!!")).toBe("");
  });

  it("normaliza chaves de atributos para camelCase", () => {
    expect(normalizeAttributeKey("Tipo de produção")).toBe("tipoDeProducao");
    expect(normalizeAttributeKey("monthly_capacity")).toBe("monthlyCapacity");
    expect(normalizeAttributeKey("Monthly Capacity")).toBe("monthlyCapacity");
    expect(normalizeAttributeKey("TipoDeProdução")).toBe("tipoDeProducao");
    expect(normalizeAttributeKey("!!!")).toBe("");
  });

  it("limita o comprimento dos identificadores", () => {
    expect(normalizeCategorySlug("a".repeat(120))).toHaveLength(80);
    expect(normalizeAttributeKey("a".repeat(120))).toHaveLength(60);
  });
});
