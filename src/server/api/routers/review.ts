import { z } from "zod";
import { organizationProcedure, router } from "@/server/api/trpc";
import { createReview } from "@/server/modules/deals/review";

export const reviewRouter = router({
  create: organizationProcedure
    .input(
      z.object({
        dealId: z.string().min(1),
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().min(1).max(2000).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      createReview({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        userId: ctx.session.user.id,
        role: ctx.membership.role,
        input,
      }),
    ),
});
