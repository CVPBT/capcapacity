import type { PrismaClient } from "@/generated/prisma/client";
import { getEmbeddingProvider } from "@/server/modules/embeddings";
import { getEmbeddingConfig } from "@/server/modules/embeddings/config";
import {
  assertValidEmbedding,
  type EmbeddingProvider,
} from "@/server/modules/embeddings/provider";
import type { ListingKind } from "@/server/modules/embeddings/types";
import { reciprocalRankFusion } from "@/server/modules/search/rrf";
import type { SearchListingFilters } from "@/server/modules/search/types";
import {
  vectorSearch as defaultVectorSearch,
  type VectorSearchArgs,
  type VectorSearchResult,
} from "@/server/modules/search/vector";

export type SearchCandidate = {
  id: string;
  [key: string]: unknown;
};

export type LexicalSearchArgs = {
  kind: ListingKind;
  query: string;
  limit: number;
  categoryId?: string | null;
  organizationId?: string | null;
};

/**
 * Contrato de integração com a pesquisa lexical (Workstream A).
 *
 * Aceita um array de candidatos ou um objeto `{ items }` (o formato do
 * `search.listings`), para que a ligação no router seja uma linha:
 *
 * ```ts
 * const result = await hybridSearch({
 *   db,
 *   kind: input.kind,
 *   query: input.q,
 *   limit: input.limit,
 *   categoryId: input.categoryId,
 *   organizationId: input.organizationId,
 *   lexicalSearch: ({ kind, query, limit, categoryId }) =>
 *     searchListings({ kind, query, limit, categoryId }),
 * });
 * ```
 */
export type LexicalSearch = (
  args: LexicalSearchArgs,
) => Promise<
  readonly SearchCandidate[] | { items: readonly SearchCandidate[] }
>;

export type HybridCandidate = SearchCandidate & {
  rrfScore: number | null;
  lexicalRank: number | null;
  vectorRank: number | null;
};

export type HybridSearchResult = {
  items: HybridCandidate[];
  system: "lexical" | "hybrid";
  degraded: boolean;
  degradedReason: string | null;
  vectorUsed: boolean;
  lexicalCount: number;
  vectorCount: number;
};

export type HybridSearchArgs = {
  db: PrismaClient;
  kind: ListingKind;
  query: string;
  lexicalSearch: LexicalSearch;
  model: string;
  dimensions: number;
  limit: number;
  categoryId?: string | null;
  organizationId?: string | null;
  /** Public market: hide the viewer's own listings. */
  excludeOrganizationId?: string | null;
  filters?: SearchListingFilters;
  scope?: "public" | "organization";
  lexicalLimit?: number;
  vectorLimit?: number;
  vectorEnabled?: boolean;
  hybridEnabled?: boolean;
  provider?: EmbeddingProvider;
  queryEmbedding?: readonly number[];
  timeoutMs?: number;
  vectorSearchFn?: (args: VectorSearchArgs) => Promise<VectorSearchResult>;
};

function clampLimit(limit: number, fallback: number): number {
  if (!Number.isFinite(limit) || limit <= 0) {
    return fallback;
  }

  return Math.min(Math.trunc(limit), 200);
}

function normalizeLexical(
  result: readonly SearchCandidate[] | { items: readonly SearchCandidate[] },
): readonly SearchCandidate[] {
  if (Array.isArray(result)) {
    return result as readonly SearchCandidate[];
  }

  return (result as { items: readonly SearchCandidate[] }).items;
}

function toFallbackItems(
  candidates: readonly SearchCandidate[],
): HybridCandidate[] {
  return candidates.map((candidate, index) => ({
    ...candidate,
    rrfScore: null,
    lexicalRank: index + 1,
    vectorRank: null,
  }));
}

function mergeCandidate(
  lexical: SearchCandidate | undefined,
  vector: SearchCandidate | undefined,
): SearchCandidate {
  return {
    ...(vector ?? {}),
    ...(lexical ?? {}),
    id: lexical?.id ?? vector?.id ?? "",
  };
}

/**
 * Pesquisa híbrida com RRF (`k=60`) e fallback lexical.
 *
 * A função lexical é injetada: este módulo não importa o serviço/router do
 * Workstream A. A recuperação vetorial é exata, filtra `ACTIVE` dentro do
 * CTE e respeita o `organizationId` quando o scope é privado.
 *
 * Se o provider/vetor falhar, devolve o resultado lexical com
 * `degraded=true`; se as flags estiverem desligadas, nem chega a chamar o
 * provider nem o SQL vetorial.
 */
export async function hybridSearch(
  args: HybridSearchArgs,
): Promise<HybridSearchResult> {
  const config = getEmbeddingConfig();
  const vectorEnabled = args.vectorEnabled ?? config.vectorEnabled;
  const hybridEnabled = args.hybridEnabled ?? config.hybridEnabled;
  const limit = clampLimit(args.limit, 20);

  if (args.provider && args.provider.model !== args.model) {
    throw new Error(
      `Modelo do provider (${args.provider.model}) difere do modelo da pesquisa (${args.model}).`,
    );
  }

  if (args.provider && args.provider.dimensions !== args.dimensions) {
    throw new Error(
      `Dimensões do provider (${args.provider.dimensions}) diferem das da pesquisa (${args.dimensions}).`,
    );
  }

  const lexicalLimit = clampLimit(args.lexicalLimit ?? limit * 4, limit);
  const vectorLimit = clampLimit(args.vectorLimit ?? limit * 4, limit);

  const lexical = Promise.resolve().then(() =>
    args.lexicalSearch({
      kind: args.kind,
      query: args.query,
      limit: lexicalLimit,
      categoryId: args.categoryId,
      organizationId: args.organizationId,
    }),
  );

  if (!vectorEnabled || !hybridEnabled) {
    const candidates = normalizeLexical(await lexical);

    return {
      items: toFallbackItems(candidates).slice(0, limit),
      system: "lexical",
      degraded: false,
      degradedReason: null,
      vectorUsed: false,
      lexicalCount: candidates.length,
      vectorCount: 0,
    };
  }

  let queryEmbedding = args.queryEmbedding;
  let degradedReason: string | null = null;

  if (!queryEmbedding) {
    try {
      const provider = args.provider ?? getEmbeddingProvider(config);
      const vector = await provider.embedQuery(args.query, {
        timeoutMs: args.timeoutMs,
      });
      assertValidEmbedding(vector, args.dimensions);
      queryEmbedding = vector;
    } catch {
      degradedReason = "embedding-indisponivel";
    }
  }

  if (!queryEmbedding) {
    const candidates = normalizeLexical(await lexical);

    return {
      items: toFallbackItems(candidates).slice(0, limit),
      system: "lexical",
      degraded: true,
      degradedReason,
      vectorUsed: false,
      lexicalCount: candidates.length,
      vectorCount: 0,
    };
  }

  const searchVector = args.vectorSearchFn ?? defaultVectorSearch;
  const [lexicalResult, vectorResult] = await Promise.allSettled([
    lexical,
    searchVector({
      db: args.db,
      kind: args.kind,
      queryEmbedding,
      model: args.model,
      dimensions: args.dimensions,
      limit: vectorLimit,
      categoryId: args.categoryId,
      organizationId: args.organizationId,
      excludeOrganizationId: args.excludeOrganizationId,
      filters: args.filters,
      scope: args.scope,
    }),
  ]);

  const lexicalCandidates =
    lexicalResult.status === "fulfilled"
      ? normalizeLexical(lexicalResult.value)
      : [];
  const vectorItems =
    vectorResult.status === "fulfilled" ? vectorResult.value.items : [];

  if (
    lexicalResult.status === "rejected" &&
    vectorResult.status === "rejected"
  ) {
    throw lexicalResult.reason;
  }

  if (vectorResult.status === "rejected") {
    degradedReason = "pesquisa-vetorial-indisponivel";
  } else if (lexicalResult.status === "rejected") {
    degradedReason = "pesquisa-lexical-indisponivel";
  }

  if (vectorItems.length === 0 && lexicalCandidates.length === 0) {
    return {
      items: [],
      system: "lexical",
      degraded: degradedReason !== null,
      degradedReason,
      vectorUsed: false,
      lexicalCount: 0,
      vectorCount: 0,
    };
  }

  const lexicalById = new Map(
    lexicalCandidates.map((candidate) => [candidate.id, candidate]),
  );
  const vectorById = new Map(
    vectorItems.map((candidate) => [
      candidate.id,
      candidate as SearchCandidate,
    ]),
  );
  const fused = reciprocalRankFusion(
    [lexicalCandidates, vectorItems.map((item) => item as SearchCandidate)],
    { k: 60, limit },
  );

  const items: HybridCandidate[] = fused.map((entry) => {
    const merged = mergeCandidate(
      lexicalById.get(entry.id),
      vectorById.get(entry.id),
    );

    return {
      ...merged,
      id: entry.id,
      rrfScore: entry.score,
      lexicalRank: entry.ranks[0] ?? null,
      vectorRank: entry.ranks[1] ?? null,
    };
  });

  return {
    items,
    system: vectorItems.length > 0 ? "hybrid" : "lexical",
    degraded: degradedReason !== null,
    degradedReason,
    vectorUsed: vectorItems.length > 0,
    lexicalCount: lexicalCandidates.length,
    vectorCount: vectorItems.length,
  };
}
