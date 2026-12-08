import type { PrismaClient } from "@/generated/prisma/client";
import { hasActiveContract } from "@/server/modules/contracts/service";

// O website é um canal de contacto: só pode ser devolvido à própria empresa ou
// a quem já teve os contactos revelados por uma introdução aceite e mantém um
// contrato ativo. A regra vive aqui para ser partilhada pelo perfil público e
// pelo detalhe de listagens sem criar dependências circulares entre módulos.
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

  // Sem contrato ativo de ambos os lados não há acesso a canais de contacto
  // de terceiros, mesmo que exista uma introdução antiga com contactos
  // revelados.
  const [viewerHasContract, companyHasContract] = await Promise.all([
    hasActiveContract(db, viewerOrganizationId),
    hasActiveContract(db, companyId),
  ]);

  if (!viewerHasContract || !companyHasContract) {
    return false;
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
