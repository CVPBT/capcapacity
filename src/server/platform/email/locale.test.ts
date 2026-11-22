import { describe, expect, it, vi } from "vitest";
import {
  normalizeEmailLocale,
  resolveInvitationLocale,
} from "@/server/platform/email/locale";

describe("locale de email", () => {
  it("normaliza pt/en e ignora tags desconhecidas", () => {
    expect(normalizeEmailLocale("pt")).toBe("pt");
    expect(normalizeEmailLocale("pt-PT")).toBe("pt");
    expect(normalizeEmailLocale("EN-us")).toBe("en");
    expect(normalizeEmailLocale("fr")).toBe("pt");
    expect(normalizeEmailLocale(null)).toBe("pt");
    expect(normalizeEmailLocale(undefined)).toBe("pt");
  });

  it("usa o locale da conta convidada quando existe", async () => {
    const lookup = vi.fn(async () => "en-GB");

    await expect(
      resolveInvitationLocale("Ana@Example.com", "pt", lookup),
    ).resolves.toBe("en");
    expect(lookup).toHaveBeenCalledWith("ana@example.com");
  });

  it("usa o locale de quem convida quando o email ainda não tem conta", async () => {
    const lookup = vi.fn(async () => null);

    await expect(
      resolveInvitationLocale("ana@example.com", "en", lookup),
    ).resolves.toBe("en");
  });

  it("cai para pt quando ninguém tem locale válido", async () => {
    const lookup = vi.fn(async () => null);

    await expect(
      resolveInvitationLocale("ana@example.com", "fr", lookup),
    ).resolves.toBe("pt");
  });

  it("falha de lookup não bloqueia o convite", async () => {
    const lookup = vi.fn(async () => {
      throw new Error("db down");
    });

    await expect(
      resolveInvitationLocale("ana@example.com", "en", lookup),
    ).resolves.toBe("en");
  });

  it("locale inválido da conta convidada cai para o de quem convida", async () => {
    const lookup = vi.fn(async () => "fr");

    await expect(
      resolveInvitationLocale("ana@example.com", "en", lookup),
    ).resolves.toBe("en");
  });
});
