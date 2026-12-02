/**
 * O desempate semântico no matching é opt-in e nunca substitui as regras.
 * Só deve ser ligado depois de a avaliação (`docs/eval/matching.md`) mostrar
 * que melhora a ordem entre pares com o mesmo `rankingScore`.
 */
export function isMatchingSemanticEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return ["1", "true", "yes", "on"].includes(
    (env.MATCHING_SEMANTIC_ENABLED ?? "").trim().toLowerCase(),
  );
}
