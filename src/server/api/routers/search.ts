import { z } from "zod";
import { publicProcedure, router } from "@/server/api/trpc";
import { searchListings } from "@/server/modules/search/service";
import {
  SEARCH_DEFAULT_LIMIT,
  SEARCH_KINDS,
  SEARCH_MAX_LIMIT,
  SEARCH_SORTS,
} from "@/server/modules/search/types";

/**
 * Pesquisa pública no catálogo `ACTIVE`.
 *
 * `q` é livre (até 120 caracteres); a normalização, sinónimos e ranking são
 * responsabilidade do módulo `search`. `cursor` é opaco e devolvido pelo
 * servidor — não deve ser construído pelo cliente.
 */
export const searchRouter = router({
  listings: publicProcedure
    .input(
      z.object({
        kind: z.enum(SEARCH_KINDS),
        q: z.string().trim().max(120).optional(),
        categoryId: z.string().min(1).max(64).optional(),
        cursor: z.string().max(120).optional(),
        limit: z
          .number()
          .int()
          .min(1)
          .max(SEARCH_MAX_LIMIT)
          .default(SEARCH_DEFAULT_LIMIT),
        sort: z.enum(SEARCH_SORTS).optional(),
      }),
    )
    .query(({ ctx, input }) => searchListings({ db: ctx.db, input })),
});
