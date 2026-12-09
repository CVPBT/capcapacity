import { z } from "zod";
import { organizationProcedure, router } from "@/server/api/trpc";
import { requireActiveContract } from "@/server/modules/contracts/service";
import {
  getMatch,
  listMatches,
  listMatchFilters,
  type MatchScope,
} from "@/server/modules/matching/service";

const scopeSchema = z.enum(["all", "offers", "needs", "offer", "need"]);

export const matchRouter = router({
  filters: organizationProcedure.query(async ({ ctx }) => {
    await requireActiveContract(ctx.db, ctx.activeOrganizationId);

    return listMatchFilters({
      db: ctx.db,
      organizationId: ctx.activeOrganizationId,
    });
  }),

  byPair: organizationProcedure
    .input(
      z.object({
        offerId: z.string().min(1),
        needId: z.string().min(1),
      }),
    )
    .query(async ({ ctx, input }) => {
      await requireActiveContract(ctx.db, ctx.activeOrganizationId);

      return getMatch({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        offerId: input.offerId,
        needId: input.needId,
      });
    }),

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
    .query(async ({ ctx, input }) => {
      await requireActiveContract(ctx.db, ctx.activeOrganizationId);

      return listMatches({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        scope: input.scope as MatchScope,
        offerId: input.offerId,
        needId: input.needId,
      });
    }),
});
