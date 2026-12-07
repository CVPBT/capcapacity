import "server-only";
import {
  DEFAULT_COMMISSION_RATE,
  MAX_COMMISSION_AMOUNT,
  MIN_COMMISSION_AMOUNT,
} from "@/server/modules/deals/commission";
import type { DealTerms } from "./types";

// Termos apresentados antes de um pedido/aceitação. A versão vem sempre de
// `intro.terms`; os limites de comissão são os guardrails do servidor e nunca
// são lidos a partir de uma constante do cliente.
export const NON_CIRCUMVENTION_MONTHS = 12;

export function buildDealTerms(version: string): DealTerms {
  return {
    version,
    policy: {
      rate: Number(DEFAULT_COMMISSION_RATE.toString()),
      minimum: Number(MIN_COMMISSION_AMOUNT.toString()),
      maximum: Number(MAX_COMMISSION_AMOUNT.toString()),
      nonCircumventionMonths: NON_CIRCUMVENTION_MONTHS,
    },
  };
}
