import { z } from "zod";
import { assertRole, organizationProcedure, router } from "@/server/api/trpc";

export const organizationRouter = router({
  // Perfil de domínio da organização ativa (isolado por `organizationId`).
  profile: organizationProcedure.query(async ({ ctx }) => {
    const profile = await ctx.db.companyProfile.findUnique({
      where: { organizationId: ctx.activeOrganizationId },
    });

    return {
      organizationId: ctx.activeOrganizationId,
      role: ctx.membership.role,
      profile,
    };
  }),

  // Só `owner`/`admin` podem editar o perfil.
  updateProfile: organizationProcedure
    .input(
      z.object({
        description: z.string().max(2000).optional(),
        website: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      assertRole(ctx.membership.role, ["owner", "admin"]);

      return ctx.db.companyProfile.upsert({
        where: { organizationId: ctx.activeOrganizationId },
        update: input,
        create: { organizationId: ctx.activeOrganizationId, ...input },
      });
    }),
});
