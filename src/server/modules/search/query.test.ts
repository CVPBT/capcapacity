import { describe, expect, it } from "vitest";
import {
  buildSearchQuery,
  decodeSearchCursor,
  encodeSearchCursor,
  hasListingFilters,
  InvalidSearchCursorError,
  normalizeListingFilters,
  normalizeText,
  resolveSort,
} from "./query";
import { relatedTermsFor } from "./synonyms";

describe("normalização lexical", () => {
  it("remove acentos, caixa e pontuação", () => {
    expect(normalizeText("  Câmara Frigorífica — 200 m²! ")).toBe(
      "camara frigorifica 200 m2",
    );
  });

  it("trata strings vazias", () => {
    expect(normalizeText("   ")).toBe("");
  });
});

describe("sinónimos", () => {
  it("expande frigorífico para a cadeia de frio", () => {
    const terms = relatedTermsFor("frigorifico");

    expect(terms).toContain("frigorificado");
    expect(terms).toContain("congelacao");
    expect(terms).toContain("frio");
  });

  it("reconhece plurais simples", () => {
    expect(relatedTermsFor("embalagens")).toContain("copacking");
  });

  it("aplica sinónimos da categoria", () => {
    expect(relatedTermsFor("usinagem", "producao-cnc")).toContain("cnc");
  });
});

describe("construção do tsquery", () => {
  it("mantém os tokens originais e combina grupos com AND", () => {
    const query = buildSearchQuery("armazem frigorifico");

    expect(query.hasFullText).toBe(true);
    expect(query.tsQuery).toContain("armazem");
    expect(query.tsQuery).toContain("frigorificado");
    expect(query.tsQuery).toContain(" & ");
    expect(query.tsQuery).toContain(" | ");
  });

  it("remove stopwords", () => {
    const query = buildSearchQuery("capacidade para embalagem");

    expect(query.tokens).toEqual(["capacidade", "embalagem"]);
    expect(query.tsQuery).not.toContain("para");
  });

  it("não concatena pontuação perigosa no tsquery", () => {
    const query = buildSearchQuery("'; drop table offers; --");

    expect(query.tsQuery).not.toContain(";");
    expect(query.tsQuery).not.toContain("--");
    expect(query.tsQuery).not.toContain("'");
  });

  it("devolve hasFullText falso para input vazio", () => {
    expect(buildSearchQuery("   ").hasFullText).toBe(false);
  });
});

describe("filtros de listagem", () => {
  it("normaliza espaços, remove vazios e deduplica certificações", () => {
    expect(
      normalizeListingFilters({
        location: "  Braga  ",
        type: " ",
        material: " Aço ",
        minCapacity: 500,
        certifications: [" ISO 9001 ", "ISO 9001", "", "AS9100"],
        temperature: true,
        availability: " Imediata ",
      }),
    ).toEqual({
      location: "Braga",
      material: "Aço",
      minCapacity: 500,
      certifications: ["ISO 9001", "AS9100"],
      temperature: true,
      availability: "Imediata",
    });
  });

  it("descarta capacidade inválida e temperatura falsa", () => {
    expect(
      normalizeListingFilters({
        minCapacity: Number.NaN,
        temperature: false,
      }),
    ).toEqual({});
  });

  it("deteta se há filtros efetivos", () => {
    expect(hasListingFilters({})).toBe(false);
    expect(hasListingFilters({ certifications: [] })).toBe(false);
    expect(hasListingFilters({ temperature: false })).toBe(false);
    expect(hasListingFilters({ location: "Porto" })).toBe(true);
    expect(hasListingFilters({ minCapacity: 0 })).toBe(true);
    expect(hasListingFilters({ certifications: ["ISO 9001"] })).toBe(true);
  });

  it("resolve o sort de capacidade e o default sem query", () => {
    expect(resolveSort("capacity", false)).toBe("capacity");
    expect(resolveSort(undefined, false)).toBe("recent");
    expect(resolveSort(undefined, true)).toBe("relevance");
  });
});

describe("cursor opaco", () => {
  it("faz round-trip do offset", () => {
    expect(decodeSearchCursor(encodeSearchCursor(24))).toBe(24);
    expect(decodeSearchCursor(null)).toBe(0);
  });

  it("rejeita cursores inválidos ou acima do limite", () => {
    expect(() => decodeSearchCursor("lixo")).toThrow(InvalidSearchCursorError);
    expect(() =>
      decodeSearchCursor(Buffer.from("offset:9999").toString("base64url")),
    ).toThrow(InvalidSearchCursorError);
    expect(() =>
      decodeSearchCursor(Buffer.from("offset:-1").toString("base64url")),
    ).toThrow(InvalidSearchCursorError);
  });
});
