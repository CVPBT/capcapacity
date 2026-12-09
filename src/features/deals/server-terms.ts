import "server-only";
import { DEFAULT_COMMISSION_RATE } from "@/server/modules/deals/commission";
import type { DealTerms } from "./types";

// Termos apresentados antes de um pedido/aceitação. A versão vem sempre de
// `intro.terms`; a taxa é a do contrato (5%, sem mínimos nem máximos).
export const NON_CIRCUMVENTION_MONTHS = 12;

export function buildDealTerms(version: string): DealTerms {
  return {
    version,
    policy: {
      rate: Number(DEFAULT_COMMISSION_RATE.toString()),
      nonCircumventionMonths: NON_CIRCUMVENTION_MONTHS,
    },
  };
}
