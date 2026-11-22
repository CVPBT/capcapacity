import { beforeEach, describe, expect, it } from "vitest";
import {
  localeAlternates,
  localizedPath,
  publicPageMetadata,
  siteUrl,
  truncateDescription,
} from "./seo";

beforeEach(() => {
  delete process.env.NEXT_PUBLIC_APP_URL;
});

describe("SEO público", () => {
  it("constrói caminhos localizados sem barra final", () => {
    expect(localizedPath("pt")).toBe("/pt");
    expect(localizedPath("en", "/")).toBe("/en");
    expect(localizedPath("pt", "/market")).toBe("/pt/market");
    expect(localizedPath("en", "offers/1")).toBe("/en/offers/1");
  });

  it("gera canonical e alternates nos dois locales", () => {
    const alternates = localeAlternates("pt", "/offers/1");

    expect(alternates.canonical).toBe("http://localhost:3000/pt/offers/1");
    expect(alternates.languages).toMatchObject({
      pt: "http://localhost:3000/pt/offers/1",
      en: "http://localhost:3000/en/offers/1",
    });
  });

  it("respeita NEXT_PUBLIC_APP_URL e remove barras finais", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://capcapacity.example/";

    expect(siteUrl()).toBe("https://capcapacity.example");
    expect(localeAlternates("en", "/market").canonical).toBe(
      "https://capcapacity.example/en/market",
    );
  });

  it("corta descrições longas em fronteira de palavra", () => {
    const text = `${"palavra ".repeat(30)}fim`;

    expect(truncateDescription(text, "fallback").length).toBeLessThanOrEqual(
      160,
    );
    expect(truncateDescription(null, "fallback")).toBe("fallback");
    expect(truncateDescription("  texto  ", "fallback")).toBe("texto");
  });

  it("inclui canonical, Open Graph e título sem duplicar a marca", () => {
    const listing = publicPageMetadata({
      locale: "pt",
      path: "/offers/1",
      title: "Câmara frigorífica",
      description: "Descrição",
      type: "article",
    });

    expect(listing.title).toBe("Câmara frigorífica · CapCapacity");
    expect(listing.alternates?.canonical).toBe(
      "http://localhost:3000/pt/offers/1",
    );
    expect(listing.openGraph).toMatchObject({
      type: "article",
      locale: "pt_PT",
    });

    const home = publicPageMetadata({
      locale: "en",
      path: "/",
      title: "CapCapacity — B2B Capacity Sharing Platform",
      description: "Description",
    });

    expect(home.title).toBe("CapCapacity — B2B Capacity Sharing Platform");
  });
});
