import { protectedProcedure, router } from "@/server/api/trpc";

export const meRouter = router({
  // Utilizador autenticado + organização ativa + papel.
  get: protectedProcedure.query(({ ctx }) => ({
    user: {
      id: ctx.session.user.id,
      name: ctx.session.user.name,
      email: ctx.session.user.email,
      locale: ctx.session.user.locale,
    },
    activeOrganizationId: ctx.activeOrganizationId,
    role: ctx.membership?.role ?? null,
  })),
});
