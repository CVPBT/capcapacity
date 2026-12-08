import { z } from "zod";
import { protectedProcedure, router } from "@/server/api/trpc";
import { getPublicCompany } from "@/server/modules/companies/service";

export const companyRouter = router({
  bySlug: protectedProcedure
    .input(z.object({ slug: z.string().min(1) }))
    .query(({ ctx, input }) =>
      getPublicCompany(
        ctx.db,
        input.slug,
        ctx.session.session.activeOrganizationId,
      ),
    ),
});
