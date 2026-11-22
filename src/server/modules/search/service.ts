import { TRPCError } from "@trpc/server";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  buildSearchQuery,
  decodeSearchCursor,
  encodeSearchCursor,
  InvalidSearchCursorError,
  resolveSort,
} from "./query";
import {
  browseListings,
  searchListings as searchRepository,
} from "./repository";
import {
  SEARCH_MAX_OFFSET,
  type SearchListingsInput,
  type SearchListingsPage,
} from "./types";

type Db = PrismaClient;

export async function searchListings(args: {
  db: Db;
  input: SearchListingsInput;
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
    return { items: [], nextCursor: null };
  }

  const limit = Math.min(input.limit ?? 20, SEARCH_MAX_OFFSET - offset);

  if (limit <= 0) {
    return { items: [], nextCursor: null };
  }

  const rawQuery = input.q?.trim() ?? "";
  const hasQuery = rawQuery.length > 1;

  let categorySlug: string | null = null;

  if (input.categoryId) {
    const category = await db.category.findUnique({
      where: { id: input.categoryId },
      select: { slug: true },
    });

    if (!category) {
      return { items: [], nextCursor: null };
    }

    categorySlug = category.slug;
  }

  const sort = resolveSort(input.sort, hasQuery);
  const query = buildSearchQuery(rawQuery, { categorySlug });

  const page =
    hasQuery && query.hasFullText
      ? await searchRepository({
          db,
          kind: input.kind,
          query,
          categoryId: input.categoryId,
          limit,
          offset,
          sort,
        })
      : await browseListings({
          db,
          kind: input.kind,
          categoryId: input.categoryId,
          limit,
          offset,
          sort: sort === "relevance" ? "recent" : sort,
        });

  const nextOffset = offset + limit;

  return {
    items: page.items,
    nextCursor:
      page.hasMore && nextOffset < SEARCH_MAX_OFFSET
        ? encodeSearchCursor(nextOffset)
        : null,
  };
}
