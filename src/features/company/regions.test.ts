import { describe, expect, it } from "vitest";
import {
  hasRegionList,
  regionBelongsToCountry,
  regionDefinitions,
  regionForCity,
  regionName,
  regionOptions,
} from "./regions";

describe("regiões ISO 3166-2", () => {
  it("cobre os 20 distritos e regiões autónomas de Portugal", () => {
    const definitions = regionDefinitions("PT");

    expect(definitions).toHaveLength(20);
    expect(new Set(definitions.map((region) => region.code)).size).toBe(20);
    expect(definitions[0]).toMatchObject({ code: "PT-01" });
    expect(definitions).toContainEqual({
      code: "PT-03",
      name: { pt: "Braga", en: "Braga" },
    });
    expect(definitions).toContainEqual({
      code: "PT-20",
      name: {
        pt: "Região Autónoma dos Açores",
        en: "Azores",
      },
    });
    expect(definitions).toContainEqual({
      code: "PT-30",
      name: {
        pt: "Região Autónoma da Madeira",
        en: "Madeira",
      },
    });
  });

  it("devolve opções localizadas só para países com lista curada", () => {
    const pt = regionOptions("pt", "pt");
    const en = regionOptions("PT", "en");

    expect(pt).toHaveLength(20);
    expect(en).toHaveLength(20);
    expect(pt.find((option) => option.code === "PT-11")?.name).toBe("Lisboa");
    expect(en.find((option) => option.code === "PT-11")?.name).toBe("Lisbon");
    expect(regionOptions("ES", "pt")).toEqual([]);
    expect(hasRegionList("PT")).toBe(true);
    expect(hasRegionList("ES")).toBe(false);
  });

  it("resolve nomes e valida a pertença ao país", () => {
    expect(regionName("PT-03", "pt")).toBe("Braga");
    expect(regionName("PT-20", "en")).toBe("Azores");
    expect(regionName("XX-99", "pt")).toBe("XX-99");
    expect(regionName(null, "pt")).toBe("");
    expect(regionBelongsToCountry("PT-13", "PT")).toBe(true);
    expect(regionBelongsToCountry("PT-13", "ES")).toBe(false);
  });

  it("mapeia cidades conhecidas para o distrito correto", () => {
    expect(regionForCity("Braga")).toBe("PT-03");
    expect(regionForCity("Guimarães")).toBe("PT-03");
    expect(regionForCity("guimaraes")).toBe("PT-03");
    expect(regionForCity("Porto, Portugal")).toBe("PT-13");
    expect(regionForCity("Lisboa")).toBe("PT-11");
    expect(regionForCity("Faro")).toBe("PT-08");
    expect(regionForCity("Açores")).toBe("PT-20");
    expect(regionForCity("Madeira")).toBe("PT-30");
    expect(regionForCity("Cidade Desconhecida")).toBeNull();
    expect(regionForCity(null)).toBeNull();
  });
});
