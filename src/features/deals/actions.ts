"use server";

import { buildDealTerms } from "@/features/deals/server-terms";
import type { ManagedDealsContext } from "@/features/deals/types";
import { createCaller } from "@/server/api/caller";

// O CTA em `/matches` é um Client Component. Esta ação devolve os termos
// efetivos para o diálogo; `enabled` fica falso quando não há sessão ou
// organização ativa.
export async function getManagedDealsContext(): Promise<ManagedDealsContext> {
  try {
    const caller = await createCaller();
    const { version } = await caller.intro.terms();

    return { enabled: true, terms: buildDealTerms(version) };
  } catch {
    // Sem organização ativa ou sessão inválida: não mostrar o CTA. A página
    // de matches já trata estes casos com redirect/ativação.
    return { enabled: false, terms: null };
  }
}
