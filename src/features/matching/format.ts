import type { MatchFactor } from "./types";

export const LOW_COVERAGE_THRESHOLD = 0.6;

export function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

// Mostra primeiro o que explica um resultado pior: incompatibilidades,
// correspondências parciais e requisitos obrigatórios.
export function factorPriority(factor: MatchFactor): number {
  switch (factor.status) {
    case "mismatch":
      return factor.required ? 0 : 1;
    case "partial":
      return factor.required ? 2 : 3;
    case "unknown":
      return factor.required ? 4 : 5;
    default:
      return factor.required ? 6 : 7;
  }
}
