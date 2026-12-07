import { describe, expect, it } from "vitest";
import {
  assertManagedDealTermsAccepted,
  MANAGED_DEALS_TERMS_VERSION,
} from "./terms";

function errorCode(action: () => void): string | null {
  try {
    action();
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? null;
  }
}

describe("termos dos deals geridos", () => {
  it("aceita a versão atual com aceitação explícita", () => {
    expect(
      errorCode(() =>
        assertManagedDealTermsAccepted({
          acceptTerms: true,
          termsVersion: MANAGED_DEALS_TERMS_VERSION,
        }),
      ),
    ).toBeNull();
  });

  it("exige aceitação explícita", () => {
    expect(
      errorCode(() =>
        assertManagedDealTermsAccepted({
          acceptTerms: false,
          termsVersion: MANAGED_DEALS_TERMS_VERSION,
        }),
      ),
    ).toBe("BAD_REQUEST");
  });

  it("rejeita versões antigas ou desconhecidas", () => {
    expect(
      errorCode(() =>
        assertManagedDealTermsAccepted({
          acceptTerms: true,
          termsVersion: "versao-antiga",
        }),
      ),
    ).toBe("BAD_REQUEST");
  });
});
