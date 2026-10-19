import { describe, expect, it } from "vitest";
import { isTrustedOrigin } from "./origins";

describe("origens confiáveis", () => {
  it("aceita as portas locais em desenvolvimento", () => {
    expect(isTrustedOrigin("http://localhost:3000")).toBe(true);
    expect(isTrustedOrigin("http://localhost:3001")).toBe(true);
  });

  it("rejeita origens externas", () => {
    expect(isTrustedOrigin("https://evil.example")).toBe(false);
    expect(isTrustedOrigin("http://localhost:9999")).toBe(false);
  });

  it("rejeita a ausência de origem", () => {
    expect(isTrustedOrigin(null)).toBe(false);
  });
});
