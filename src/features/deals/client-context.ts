"use client";

import { getManagedDealsContext } from "@/features/deals/actions";
import type { ManagedDealsContext } from "@/features/deals/types";

// A flag e a versão dos termos são globais ao processo, não ao utilizador.
// Uma única chamada por separador evita uma server action por cartão de match.
let cached: Promise<ManagedDealsContext> | null = null;

export function loadManagedDealsContext(): Promise<ManagedDealsContext> {
  cached ??= getManagedDealsContext().catch((error: unknown) => {
    // Falhas transitórias não ficam em cache para sempre; o próximo cartão
    // pode voltar a tentar.
    cached = null;
    throw error;
  });

  return cached;
}
