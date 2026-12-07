import { TRPCError } from "@trpc/server";

// Versão dos termos da Fase 1 (comissão + não-circunvenção). É enviada pelo
// cliente em cada aceitação e persistida com a data, para que a prova
// contratual não dependa de um checkbox local.
export const MANAGED_DEALS_TERMS_VERSION = "2026-12-07";

export function assertManagedDealTermsAccepted(input: {
  acceptTerms: boolean;
  termsVersion: string;
}): void {
  if (input.acceptTerms !== true) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "É necessário aceitar explicitamente os termos dos deals.",
    });
  }

  if (input.termsVersion.trim() !== MANAGED_DEALS_TERMS_VERSION) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Versão dos termos inválida. A versão atual é ${MANAGED_DEALS_TERMS_VERSION}.`,
    });
  }
}
