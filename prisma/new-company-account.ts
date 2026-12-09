import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { regionForCity } from "../src/features/company/regions";
import type { PrismaClient } from "../src/generated/prisma/client";

// Conta de demonstração para o estado "acabou de criar conta": empresa com
// perfil básico, dono associado e sem contrato da plataforma. Consequência:
// o mercado continua visível (listagens públicas), mas correspondências,
// contactos e publicação ficam bloqueados pelo pedido de assinatura.
export const NEW_COMPANY_ACCOUNT = {
  email: "nova@capcapacity.pt",
  password: "demo12345",
  name: "Inês Barbosa",
  companyName: "Vértice Industrial",
  slug: "vertice-industrial",
  city: "Braga",
  website: "https://verticeindustrial.pt",
  sector: "cnc",
} as const;

export async function seedNewCompanyAccount(
  prisma: PrismaClient,
): Promise<void> {
  const seed = NEW_COMPANY_ACCOUNT;
  const passwordHash = await hashPassword(seed.password);

  const user = await prisma.user.upsert({
    where: { email: seed.email },
    update: {
      name: seed.name,
      emailVerified: true,
      locale: "pt",
    },
    create: {
      id: randomUUID(),
      name: seed.name,
      email: seed.email,
      emailVerified: true,
      locale: "pt",
    },
  });

  await prisma.session.deleteMany({ where: { userId: user.id } });
  await prisma.account.deleteMany({ where: { userId: user.id } });
  await prisma.account.create({
    data: {
      id: randomUUID(),
      accountId: user.id,
      providerId: "credential",
      userId: user.id,
      password: passwordHash,
    },
  });

  const existing = await prisma.organization.findUnique({
    where: { slug: seed.slug },
    select: { id: true },
  });

  if (existing) {
    // A conta é sempre recriada no estado inicial. Negócios geridos e
    // relatórios têm retenção legal (Restrict), por isso não são apagados
    // silenciosamente.
    const [deals, reports] = await Promise.all([
      prisma.deal.count({
        where: {
          OR: [
            { buyerOrganizationId: existing.id },
            { supplierOrganizationId: existing.id },
          ],
        },
      }),
      prisma.dealReport.count({
        where: {
          OR: [
            { reporterOrganizationId: existing.id },
            { counterpartOrganizationId: existing.id },
          ],
        },
      }),
    ]);

    if (deals > 0 || reports > 0) {
      throw new Error(
        "A conta nova já tem negócios/relatórios geridos. Reinicia-a manualmente.",
      );
    }

    await prisma.organization.delete({ where: { id: existing.id } });
  }

  const organization = await prisma.organization.create({
    data: {
      id: randomUUID(),
      name: seed.companyName,
      slug: seed.slug,
      metadata: JSON.stringify({ country: "PT", sector: seed.sector }),
      profile: {
        create: {
          city: seed.city,
          region: regionForCity(seed.city),
          website: seed.website,
        },
      },
    },
  });

  await prisma.member.create({
    data: {
      id: randomUUID(),
      organizationId: organization.id,
      userId: user.id,
      role: "owner",
    },
  });
}
