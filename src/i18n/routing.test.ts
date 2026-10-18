import { describe, expect, it } from "vitest";
import { routing } from "./routing";

describe("i18n routing", () => {
  it("suporta pt e en", () => {
    expect(routing.locales).toEqual(["pt", "en"]);
  });

  it("usa pt como locale por omissão", () => {
    expect(routing.defaultLocale).toBe("pt");
  });

  it("coloca o locale sempre na URL", () => {
    expect(routing.localePrefix).toBe("always");
  });
});
