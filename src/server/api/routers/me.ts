import { EMAIL_VERIFICATION_ENABLED } from "@/lib/auth/verification";
import { protectedProcedure, router } from "@/server/api/trpc";

export const meRouter = router({
  /**
   * Limpeza automática das sessões do próprio utilizador:
   * - remove sessões expiradas;
   * - mantém apenas a mais recente por dispositivo (userAgent + IP);
   * - mantém a sessão atual e no máximo 10 dispositivos ativos.
   */
  pruneSessions: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    const currentSessionId = ctx.session.session.id;
    const now = new Date();

    const sessions = await ctx.db.session.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        expiresAt: true,
      },
    });

    const keep = new Set<string>([currentSessionId]);
    const seenDevices = new Set<string>();
    const current = sessions.find((session) => session.id === currentSessionId);

    if (current) {
      seenDevices.add(`${current.userAgent ?? ""}|${current.ipAddress ?? ""}`);
    }

    for (const session of sessions) {
      if (session.id === currentSessionId) continue;
      if (session.expiresAt.getTime() <= now.getTime()) continue;

      const device = `${session.userAgent ?? ""}|${session.ipAddress ?? ""}`;
      if (seenDevices.has(device)) continue;

      seenDevices.add(device);
      keep.add(session.id);
    }

    const active = sessions.filter((session) => keep.has(session.id));
    const capped = active.slice(0, 10).map((session) => session.id);

    if (!capped.includes(currentSessionId)) {
      capped.push(currentSessionId);
    }

    const result = await ctx.db.session.deleteMany({
      where: { userId, id: { notIn: capped } },
    });

    return { removed: result.count };
  }),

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
        // Bypass temporário: sem verificação, a API também reporta true.
        emailVerified:
          ctx.session.user.emailVerified || !EMAIL_VERIFICATION_ENABLED,
        locale: ctx.session.user.locale,
      },
      organization,
      activeOrganizationId: ctx.activeOrganizationId,
      role: ctx.membership?.role ?? null,
    };
  }),
});
