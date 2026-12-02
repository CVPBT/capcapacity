/**
 * Sinal semântico para o matching offer↔need.
 *
 * O cosine nunca substitui as regras: é um bónus limitado sobre o
 * `rankingScore` atual. Pares sem embedding não são penalizados (mantêm o
 * score de regras), e pares sem score de regras só entram com o bónus.
 */
export function cosineSimilarity(
  left: readonly number[],
  right: readonly number[],
): number | null {
  if (left.length === 0 || left.length !== right.length) {
    return null;
  }

  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;

  for (let index = 0; index < left.length; index += 1) {
    const a = left[index] ?? 0;
    const b = right[index] ?? 0;
    dot += a * b;
    leftNorm += a * a;
    rightNorm += b * b;
  }

  if (leftNorm === 0 || rightNorm === 0) {
    return null;
  }

  return dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
}

export function blendSemanticScore(args: {
  ruleRanking: number | null;
  cosine: number | null;
  weight?: number;
}): number {
  const weight = Math.min(1, Math.max(0, args.weight ?? 0.15));
  const rule = args.ruleRanking;
  const cosine = args.cosine;

  // Sem score de regras, o par não é elegível: o cosine nunca resgata
  // candidatos que falharam constraints (capacidade, materiais, etc.).
  if (rule === null) {
    return 0;
  }

  if (cosine === null || weight === 0) {
    return rule;
  }

  const semantic = Math.min(1, Math.max(0, cosine));
  return rule * (1 - weight) + semantic * weight;
}

export type MatchRankingFields = {
  rankingScore: number;
  compatibilityScore: number;
  confidenceScore: number;
  semanticScore?: number | null;
};

/**
 * Ordena matches por regras e, só em caso de empate exato do `rankingScore`,
 * usa o cosine como desempate (quando ligado). O score de regras continua a
 * ser o critério primário.
 */
export function compareMatchRanking(
  left: MatchRankingFields,
  right: MatchRankingFields,
  semanticEnabled = false,
): number {
  const byRule = right.rankingScore - left.rankingScore;

  if (Math.abs(byRule) > 1e-9) {
    return byRule;
  }

  if (semanticEnabled) {
    const leftSemantic = left.semanticScore ?? Number.NEGATIVE_INFINITY;
    const rightSemantic = right.semanticScore ?? Number.NEGATIVE_INFINITY;

    if (leftSemantic !== rightSemantic) {
      return rightSemantic - leftSemantic;
    }
  }

  return (
    right.compatibilityScore - left.compatibilityScore ||
    right.confidenceScore - left.confidenceScore
  );
}
