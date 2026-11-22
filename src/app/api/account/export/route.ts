import { headers } from "next/headers";
import { auth } from "@/server/auth";
import { getPrisma } from "@/server/db";

// Portabilidade de dados (RGPD): exporta os dados pessoais do utilizador
// autenticado em JSON. Não inclui segredos (passwords, tokens de sessão).
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const db = getPrisma();
  const userId = session.user.id;

  const [user, sessions, accounts, memberships, invitations, matchAccess] =
    await Promise.all([
      db.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
          emailVerified: true,
          locale: true,
          image: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      db.session.findMany({
        where: { userId },
        select: {
          id: true,
          createdAt: true,
          updatedAt: true,
          expiresAt: true,
          ipAddress: true,
          userAgent: true,
          activeOrganizationId: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      db.account.findMany({
        where: { userId },
        select: {
          id: true,
          providerId: true,
          accountId: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      db.member.findMany({
        where: { userId },
        select: {
          role: true,
          createdAt: true,
          organization: {
            select: {
              id: true,
              name: true,
              slug: true,
              createdAt: true,
              profile: {
                select: {
                  description: true,
                  website: true,
                  location: true,
                },
              },
              offers: {
                select: {
                  id: true,
                  title: true,
                  description: true,
                  attributes: true,
                  status: true,
                  createdAt: true,
                  updatedAt: true,
                },
              },
              needs: {
                select: {
                  id: true,
                  title: true,
                  description: true,
                  attributes: true,
                  status: true,
                  createdAt: true,
                  updatedAt: true,
                },
              },
            },
          },
        },
      }),
      db.invitation.findMany({
        where: {
          OR: [{ email: session.user.email }, { inviterId: userId }],
        },
        select: {
          id: true,
          email: true,
          role: true,
          status: true,
          expiresAt: true,
          createdAt: true,
          organization: { select: { id: true, name: true, slug: true } },
        },
      }),
      db.matchAccess.findMany({
        where: { organization: { members: { some: { userId } } } },
        select: {
          id: true,
          accessType: true,
          grantedAt: true,
          expiresAt: true,
          match: {
            select: {
              offerId: true,
              needId: true,
              compatibilityScore: true,
              coverageScore: true,
              confidenceScore: true,
              calculatedAt: true,
            },
          },
        },
      }),
    ]);

  // Ações de moderação em que o utilizador foi o administrador. Os registos
  // são mantidos para auditoria após a eliminação da conta, mas os dados
  // pessoais do próprio administrador são-lhe exportáveis.
  const moderationActions = await db.moderationAction.findMany({
    where: { adminUserId: userId },
    select: {
      id: true,
      entityKind: true,
      entityId: true,
      action: true,
      reason: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const payload = {
    exportedAt: new Date().toISOString(),
    user,
    sessions,
    accounts,
    memberships,
    invitations,
    matchAccess,
    moderationActions,
  };

  const date = new Date().toISOString().slice(0, 10);

  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="capcapacity-${date}.json"`,
      "cache-control": "no-store",
    },
  });
}
