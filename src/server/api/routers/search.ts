import { z } from "zod";
import { protectedProcedure, router } from "@/server/api/trpc";
import { searchListings } from "@/server/modules/search/service";
import {
  SEARCH_DEFAULT_LIMIT,
  SEARCH_KINDS,
  SEARCH_MAX_LIMIT,
  SEARCH_SORTS,
} from "@/server/modules/search/types";

/**
 * Pesquisa autenticada no catálogo `ACTIVE`.
 *
 * `q` é livre (até 120 caracteres); a normalização, sinónimos e ranking são
 * responsabilidade do módulo `search`. `cursor` é opaco e devolvido pelo
 * servidor — não deve ser construído pelo cliente.
 */
const filterText = z.string().trim().min(1).max(120);

export const searchRouter = router({
  listings: protectedProcedure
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
        region: z
          .string()
          .trim()
          .max(6)
          .regex(/^[A-Z]{2}-[A-Z0-9]{1,3}$/)
          .optional(),
        type: filterText.optional(),
        material: filterText.optional(),
        minCapacity: z.number().min(0).max(1_000_000_000_000).optional(),
        certifications: z.array(filterText).max(20).optional(),
        temperature: z.boolean().optional(),
        availability: filterText.optional(),
      }),
    )
    .query(({ ctx, input }) =>
      searchListings({
        db: ctx.db,
        input,
        viewerOrganizationId: ctx.activeOrganizationId,
      }),
    ),
});
