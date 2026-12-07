"use server";

import { buildDealTerms } from "@/features/deals/server-terms";
import type { ManagedDealsContext } from "@/features/deals/types";
import { createCaller } from "@/server/api/caller";
import { isManagedDealsEnabled } from "@/server/modules/deals/config";

// O CTA em `/matches` é um Client Component e não pode importar a config do
// servidor. Esta ação devolve a flag e os termos efetivos para o diálogo.
export async function getManagedDealsContext(): Promise<ManagedDealsContext> {
  if (!isManagedDealsEnabled()) {
    return { enabled: false, terms: null };
  }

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
