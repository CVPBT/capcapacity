import { describe, expect, it } from "vitest";
import { FREE_PLAN_LIMITS, listingQuotaErrorMessage } from "./limits";

describe("limites do plano gratuito", () => {
  it("mantém o limite de três publicações por tipo", () => {
    expect(FREE_PLAN_LIMITS.listingsPerKind).toBe(3);
  });

  it("mantém as mensagens existentes para ofertas e necessidades", () => {
    expect(listingQuotaErrorMessage("offer")).toBe(
      "Limite do plano gratuito: 3 ofertas. Arquiva uma oferta para criar outra.",
    );
    expect(listingQuotaErrorMessage("need")).toBe(
      "Limite do plano gratuito: 3 necessidades. Arquiva uma necessidade para criar outra.",
    );
  });
});
