import { describe, expect, it } from "vitest";
import {
  buildSearchQuery,
  decodeSearchCursor,
  encodeSearchCursor,
  InvalidSearchCursorError,
  normalizeText,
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
