import { describe, expect, it } from "vitest";
import {
  isPlatformAdmin,
  normalizeAdminEmail,
  parseAdminEmails,
} from "./admin";

describe("allowlist de administradores (ADMIN_EMAILS)", () => {
  it("normaliza emails e ignora entradas vazias", () => {
    const emails = parseAdminEmails(
      " Admin@Example.com, segundo@EXAMPLE.pt ,, ",
    );

    expect([...emails]).toEqual(["admin@example.com", "segundo@example.pt"]);
    expect(normalizeAdminEmail("  ADMIN@Example.com ")).toBe(
      "admin@example.com",
    );
  });

  it("falha fechada quando a variável está vazia ou ausente", () => {
    const original = process.env.ADMIN_EMAILS;

    expect(parseAdminEmails("").size).toBe(0);
    expect(parseAdminEmails(undefined).size).toBe(0);
    expect(parseAdminEmails(null).size).toBe(0);
    expect(isPlatformAdmin("admin@example.com", "")).toBe(false);

    delete process.env.ADMIN_EMAILS;
    expect(isPlatformAdmin("admin@example.com")).toBe(false);

    if (original === undefined) {
      delete process.env.ADMIN_EMAILS;
    } else {
      process.env.ADMIN_EMAILS = original;
    }
  });

  it("ignora entradas sem email válido", () => {
    expect([...parseAdminEmails("admin, , admin@example.com")]).toEqual([
      "admin@example.com",
    ]);
  });

  it("compara emails sem distinguir maiúsculas", () => {
    expect(
      isPlatformAdmin(" Admin@Example.com ", "admin@example.com,outro@x.pt"),
    ).toBe(true);
    expect(isPlatformAdmin("intruso@example.com", "admin@example.com")).toBe(
      false,
    );
    expect(isPlatformAdmin(null, "admin@example.com")).toBe(false);
  });
});
