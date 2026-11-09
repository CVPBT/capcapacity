import { z } from "zod";
import { organizationProcedure, router } from "@/server/api/trpc";
import {
  getContactForPair,
  getContactQuota,
  unlockContact,
} from "@/server/modules/contacts/service";
import {
  listMatches,
  listMatchFilters,
  type MatchScope,
} from "@/server/modules/matching/service";

const scopeSchema = z.enum(["all", "offers", "needs", "offer", "need"]);

const pairSchema = z.object({
  offerId: z.string().uuid(),
  needId: z.string().uuid(),
});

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

  contactQuota: organizationProcedure.query(({ ctx }) =>
    getContactQuota(ctx.db, ctx.activeOrganizationId),
  ),

  contact: organizationProcedure.input(pairSchema).query(({ ctx, input }) =>
    getContactForPair({
      db: ctx.db,
      organizationId: ctx.activeOrganizationId,
      offerId: input.offerId,
      needId: input.needId,
    }),
  ),

  unlockContact: organizationProcedure
    .input(pairSchema)
    .mutation(({ ctx, input }) =>
      unlockContact({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        role: ctx.membership.role,
        offerId: input.offerId,
        needId: input.needId,
      }),
    ),
});
