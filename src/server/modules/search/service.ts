import { TRPCError } from "@trpc/server";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  getEmbeddingConfig,
  isHybridSearchEnabled,
  isVectorSearchEnabled,
} from "@/server/modules/embeddings/config";
import { hybridSearch } from "./hybrid";
import {
  buildSearchQuery,
  decodeSearchCursor,
  encodeSearchCursor,
  InvalidSearchCursorError,
  normalizeListingFilters,
  resolveSort,
} from "./query";
import {
  browseListings,
  countSearchListings,
  getFacets,
  hydrateListingsByIds,
  type RepositoryPage,
  searchListings as searchRepository,
} from "./repository";
import {
  emptySearchFacets,
  SEARCH_DEFAULT_LIMIT,
  SEARCH_MAX_OFFSET,
  type SearchListingFilters,
  type SearchListingsInput,
  type SearchListingsPage,
} from "./types";

type Db = PrismaClient;

function emptyPage(): SearchListingsPage {
  return {
    items: [],
    nextCursor: null,
    total: 0,
    facets: emptySearchFacets(),
  };
}

/**
 * Pesquisa híbrida (lexical + vector, RRF k=60) com a mesma projeção pública
 * da pesquisa lexical.
 *
 * O `hybridSearch` devolve candidatos fundidos, possivelmente só vetoriais;
 * a hidratação por IDs garante que o DTO final é sempre `SearchListingItem`
 * (nunca um item vetorial com campos internos ou contactos).
 */
async function searchHybridPage(args: {
  db: Db;
  kind: SearchListingsInput["kind"];
  rawQuery: string;
  parsedQuery: ReturnType<typeof buildSearchQuery>;
  categoryId?: string;
  filters: SearchListingFilters;
  limit: number;
  offset: number;
  viewerOrganizationId?: string | null;
}): Promise<RepositoryPage> {
  const { db, kind, rawQuery, parsedQuery, categoryId, limit, offset } = args;
  const { filters } = args;
  const config = getEmbeddingConfig();
  const candidateLimit = Math.min(offset + limit + 1, SEARCH_MAX_OFFSET);

  const [result, lexicalTotal] = await Promise.all([
    hybridSearch({
      db,
      kind,
      query: rawQuery,
      model: config.model,
      dimensions: config.dimensions,
      limit: candidateLimit,
      categoryId,
      filters,
      scope: "public",
      excludeOrganizationId: args.viewerOrganizationId,
      lexicalLimit: Math.min(
        Math.max(candidateLimit * 4, 20),
        SEARCH_MAX_OFFSET,
      ),
      vectorLimit: Math.min(
        Math.max(candidateLimit * 4, 20),
        SEARCH_MAX_OFFSET,
      ),
      lexicalSearch: async ({ limit: lexicalLimit }) => {
        const lexical = await searchRepository({
          db,
          kind,
          query: parsedQuery,
          categoryId,
          filters,
          limit: lexicalLimit,
          offset: 0,
          sort: "relevance",
          viewerOrganizationId: args.viewerOrganizationId,
        });

        return lexical.items;
      },
    }),
    countSearchListings({
      db,
      kind,
      query: parsedQuery,
      categoryId,
      filters,
      viewerOrganizationId: args.viewerOrganizationId,
    }),
  ]);

  const ids = result.items.slice(offset, offset + limit).map((item) => item.id);
  const items = await hydrateListingsByIds({
    db,
    kind,
    ids,
    viewerOrganizationId: args.viewerOrganizationId,
  });

  return {
    items,
    hasMore: result.items.length > offset + limit,
    // O total do caminho híbrido parte do conjunto lexical (FTS/trigram). Se
    // o vector acrescentar candidatos para lá desse conjunto, o máximo com o
    // número de candidatos fundidos evita mostrar um total inferior aos itens.
    total: Math.max(lexicalTotal, result.items.length),
  };
}

export async function searchListings(args: {
  db: Db;
  input: SearchListingsInput;
  viewerOrganizationId?: string | null;
}): Promise<SearchListingsPage> {
  const { db, input } = args;

  let offset: number;

  try {
    offset = decodeSearchCursor(input.cursor);
  } catch (error) {
    if (error instanceof InvalidSearchCursorError) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Cursor de pesquisa inválido.",
      });
    }

    throw error;
  }

  if (offset >= SEARCH_MAX_OFFSET) {
    return emptyPage();
  }

  const limit = Math.min(
    input.limit ?? SEARCH_DEFAULT_LIMIT,
    SEARCH_MAX_OFFSET - offset,
  );

  if (limit <= 0) {
    return emptyPage();
  }

  const rawQuery = input.q?.trim() ?? "";
  const hasQuery = rawQuery.length > 1;
  const filters = normalizeListingFilters({
    region: input.region,
    type: input.type,
    material: input.material,
    minCapacity: input.minCapacity,
    certifications: input.certifications,
    temperature: input.temperature,
    availability: input.availability,
  });

  let categorySlug: string | null = null;

  if (input.categoryId) {
    const category = await db.category.findUnique({
      where: { id: input.categoryId },
      select: { slug: true },
    });

    if (!category) {
      return emptyPage();
    }

    categorySlug = category.slug;
  }

  const sort = resolveSort(input.sort, hasQuery);
  const query = buildSearchQuery(rawQuery, { categorySlug });
  const facetsPromise = getFacets({
    db,
    kind: input.kind,
    categoryId: input.categoryId,
    viewerOrganizationId: args.viewerOrganizationId,
  });

  let page: RepositoryPage;

  if (hasQuery && query.hasFullText) {
    // O caminho vetorial recebe os mesmos filtros JSONB/perfil que o lexical
    // (ver `sql-filters.ts`), para que a fusão RRF compare candidatos que
    // cumprem as mesmas restrições. Só a ordenação por relevância é híbrida;
    // os restantes sorts continuam a usar o SQL lexical.
    const hybridEnabled =
      sort === "relevance" &&
      isVectorSearchEnabled() &&
      isHybridSearchEnabled();

    if (hybridEnabled) {
      try {
        page = await searchHybridPage({
          db,
          kind: input.kind,
          rawQuery,
          parsedQuery: query,
          categoryId: input.categoryId,
          filters,
          limit,
          offset,
          viewerOrganizationId: args.viewerOrganizationId,
        });
      } catch {
        // A pesquisa lexical continua disponível se o modelo/vetor falhar.
        page = await searchRepository({
          db,
          kind: input.kind,
          query,
          categoryId: input.categoryId,
          filters,
          limit,
          offset,
          sort,
          viewerOrganizationId: args.viewerOrganizationId,
        });
      }
    } else {
      page = await searchRepository({
        db,
        kind: input.kind,
        query,
        categoryId: input.categoryId,
        filters,
        limit,
        offset,
        sort,
        viewerOrganizationId: args.viewerOrganizationId,
      });
    }
  } else {
    page = await browseListings({
      db,
      kind: input.kind,
      categoryId: input.categoryId,
      filters,
      limit,
      offset,
      sort: sort === "relevance" ? "recent" : sort,
      viewerOrganizationId: args.viewerOrganizationId,
    });
  }

  const facets = await facetsPromise;
  const nextOffset = offset + limit;

  return {
    items: page.items,
    nextCursor:
      page.hasMore && nextOffset < SEARCH_MAX_OFFSET
        ? encodeSearchCursor(nextOffset)
        : null,
    total: page.total,
    facets,
  };
}
