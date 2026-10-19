import { z } from "zod";
import { assertRole, organizationProcedure, router } from "@/server/api/trpc";

export const organizationRouter = router({
  // Perfil de domínio da organização ativa (isolado por `organizationId`).
  profile: organizationProcedure.query(async ({ ctx }) => {
    const [organization, profile] = await Promise.all([
      ctx.db.organization.findUnique({
        where: { id: ctx.activeOrganizationId },
        select: { name: true, slug: true },
      }),
      ctx.db.companyProfile.findUnique({
        where: { organizationId: ctx.activeOrganizationId },
      }),
    ]);

    return {
      organizationId: ctx.activeOrganizationId,
      name: organization?.name ?? "",
      slug: organization?.slug ?? "",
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
        location: z.string().max(200).optional(),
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
