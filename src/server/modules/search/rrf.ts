export type RankedCandidate = {
  id: string;
};

export type RrfOptions = {
  /** Constante do paper (60 por omissão). */
  k?: number;
  /** Número máximo de itens devolvidos. */
  limit?: number;
};

export type RrfItem<T extends RankedCandidate> = {
  id: string;
  score: number;
  /** Rank 1-based em cada lista; `null` quando o item não aparece nela. */
  ranks: Array<number | null>;
  item: T;
};

/**
 * Reciprocal Rank Fusion: `score(d) = Σ 1 / (k + rank_i(d))`.
 *
 * - ranks são 1-based;
 * - duplicados dentro da mesma lista contam apenas uma vez;
 * - desempate determinístico por `id`, para paginação estável;
 * - o primeiro item encontrado é preservado como `item` (metadados).
 */
export function reciprocalRankFusion<T extends RankedCandidate>(
  lists: ReadonlyArray<readonly T[]>,
  options: RrfOptions = {},
): Array<RrfItem<T>> {
  const k = options.k ?? 60;
  const limit = options.limit ?? Number.POSITIVE_INFINITY;
  const fused = new Map<
    string,
    { score: number; ranks: Array<number | null>; item: T }
  >();

  lists.forEach((list, listIndex) => {
    const seen = new Set<string>();

    list.forEach((candidate, index) => {
      if (seen.has(candidate.id)) {
        return;
      }

      seen.add(candidate.id);
      const rank = index + 1;
      const existing = fused.get(candidate.id);

      if (existing) {
        existing.score += 1 / (k + rank);
        existing.ranks[listIndex] = rank;
        return;
      }

      const ranks = Array.from<number | null>({ length: lists.length }).fill(
        null,
      );
      ranks[listIndex] = rank;
      fused.set(candidate.id, {
        score: 1 / (k + rank),
        ranks,
        item: candidate,
      });
    });
  });

  return Array.from(fused.values())
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return left.item.id.localeCompare(right.item.id);
    })
    .slice(0, limit)
    .map((entry) => ({
      id: entry.item.id,
      score: entry.score,
      ranks: entry.ranks,
      item: entry.item,
    }));
}
