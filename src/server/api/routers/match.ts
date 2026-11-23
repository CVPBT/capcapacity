import { z } from "zod";
import { organizationProcedure, router } from "@/server/api/trpc";
import {
  listMatches,
  listMatchFilters,
  type MatchScope,
} from "@/server/modules/matching/service";

const scopeSchema = z.enum(["all", "offers", "needs", "offer", "need"]);

export const matchRouter = router({
  filters: organizationProcedure.query(({ ctx }) =>
    listMatchFilters({
      db: ctx.db,
      organizationId: ctx.activeOrganizationId,
    }),
  ),

  list: organizationProcedure
    .input(
      z
        .object({
          scope: scopeSchema.default("all"),
          offerId: z.string().min(1).optional(),
          needId: z.string().min(1).optional(),
        })
        .refine((value) => value.scope !== "offer" || Boolean(value.offerId), {
          message: "offerId é obrigatório para o filtro por oferta.",
        })
        .refine((value) => value.scope !== "need" || Boolean(value.needId), {
          message: "needId é obrigatório para o filtro por necessidade.",
        }),
    )
    .query(({ ctx, input }) =>
      listMatches({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        scope: input.scope as MatchScope,
        offerId: input.offerId,
        needId: input.needId,
      }),
    ),
});
