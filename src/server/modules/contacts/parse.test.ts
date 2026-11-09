import { describe, expect, it } from "vitest";
import {
  hasProtectedContact,
  parseProtectedContact,
} from "@/server/modules/contacts/parse";

describe("contactos protegidos", () => {
  it("lê e normaliza os contactos do metadata", () => {
    const contact = parseProtectedContact(
      JSON.stringify({
        contactName: "  Ana Silva ",
        contactEmail: " ana@example.com ",
        contactPhone: " 912345678 ",
        sector: "Metalurgia",
      }),
    );

    expect(contact).toEqual({
      name: "Ana Silva",
      email: "ana@example.com",
      phone: "912345678",
    });
    expect(hasProtectedContact(contact)).toBe(true);
  });

  it("devolve nulls para metadata inválido ou vazio", () => {
    expect(parseProtectedContact(null)).toEqual({
      name: null,
      email: null,
      phone: null,
    });
    expect(parseProtectedContact("{")).toEqual({
      name: null,
      email: null,
      phone: null,
    });
    expect(parseProtectedContact('["a"]')).toEqual({
      name: null,
      email: null,
      phone: null,
    });
    expect(
      parseProtectedContact(JSON.stringify({ sector: "Metalurgia" })),
    ).toEqual({ name: null, email: null, phone: null });
    expect(hasProtectedContact({ name: null, email: null, phone: null })).toBe(
      false,
    );
  });

  it("ignora valores que não sejam texto útil", () => {
    const contact = parseProtectedContact(
      JSON.stringify({
        contactName: 123,
        contactEmail: "   ",
        contactPhone: null,
      }),
    );

    expect(contact).toEqual({ name: null, email: null, phone: null });
  });
});
