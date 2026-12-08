import type { PrismaClient } from "@/generated/prisma/client";

// O website é um canal de contacto: só pode ser devolvido à própria empresa ou
// a quem já teve os contactos revelados por uma introdução aceite. A regra
// vive aqui para ser partilhada pelo perfil público e pelo detalhe de listagens
// sem criar dependências circulares entre módulos.
export async function canSeeCompanyWebsite(
  db: PrismaClient,
  viewerOrganizationId: string | null | undefined,
  companyId: string,
): Promise<boolean> {
  if (!viewerOrganizationId) {
    return false;
  }

  if (viewerOrganizationId === companyId) {
    return true;
  }

  const revealedIntroduction = await db.introduction.findFirst({
    where: {
      status: "ACCEPTED",
      contactRevealedAt: { not: null },
      OR: [
        {
          fromOrganizationId: viewerOrganizationId,
          toOrganizationId: companyId,
        },
        {
          fromOrganizationId: companyId,
          toOrganizationId: viewerOrganizationId,
        },
      ],
    },
    select: { id: true },
  });

  return revealedIntroduction !== null;
}
