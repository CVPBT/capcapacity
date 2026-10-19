import { protectedProcedure, router } from "@/server/api/trpc";

export const meRouter = router({
  // Utilizador autenticado + organização ativa + papel.
  get: protectedProcedure.query(async ({ ctx }) => {
    const organization = ctx.activeOrganizationId
      ? await ctx.db.organization.findUnique({
          where: { id: ctx.activeOrganizationId },
          select: { id: true, name: true, slug: true },
        })
      : null;

    return {
      user: {
        id: ctx.session.user.id,
        name: ctx.session.user.name,
        email: ctx.session.user.email,
        emailVerified: ctx.session.user.emailVerified,
        locale: ctx.session.user.locale,
      },
      organization,
      activeOrganizationId: ctx.activeOrganizationId,
      role: ctx.membership?.role ?? null,
    };
  }),
});
