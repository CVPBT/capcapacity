import { z } from "zod";
import { organizationProcedure, router } from "@/server/api/trpc";
import {
  acceptContract,
  CURRENT_TERMS_VERSION,
  getActiveContract,
} from "@/server/modules/contracts/service";

const termsVersionSchema = z.string().trim().min(1).max(50).optional();

export const contractRouter = router({
  status: organizationProcedure.query(async ({ ctx }) => {
    const contract = await getActiveContract(ctx.db, ctx.activeOrganizationId);
    const canAccept =
      ctx.membership.role === "owner" || ctx.membership.role === "admin";

    return {
      active: Boolean(contract),
      termsVersion: CURRENT_TERMS_VERSION,
      canAccept,
      contract,
    };
  }),

  accept: organizationProcedure
    .input(z.object({ termsVersion: termsVersionSchema }))
    .mutation(({ ctx, input }) =>
      acceptContract({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        userId: ctx.session.user.id,
        role: ctx.membership.role,
        termsVersion: input.termsVersion,
      }),
    ),
});
