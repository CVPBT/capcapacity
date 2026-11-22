import { describe, expect, it } from "vitest";
import { safeNextPath } from "./safe-next";

describe("safeNextPath", () => {
  it("aceita caminhos internos", () => {
    expect(safeNextPath("/accept-invitation/abc")).toBe(
      "/accept-invitation/abc",
    );
    expect(safeNextPath("/company?tab=offers")).toBe("/company?tab=offers");
  });

  it("usa o primeiro valor quando a query repete o parâmetro", () => {
    expect(safeNextPath(["/account", "/evil"])).toBe("/account");
  });

  it("rejeita URLs externas e protocol-relative", () => {
    expect(safeNextPath("https://evil.example")).toBeNull();
    expect(safeNextPath("//evil.example/path")).toBeNull();
    expect(safeNextPath("/\\evil.example")).toBeNull();
  });

  it("rejeita vazio, espaços e esquemas", () => {
    expect(safeNextPath("")).toBeNull();
    expect(safeNextPath("   ")).toBeNull();
    expect(safeNextPath("javascript:alert(1)")).toBeNull();
    expect(safeNextPath(null)).toBeNull();
  });
});
