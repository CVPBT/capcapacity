import type { PrismaClient } from "@/generated/prisma/client";
import { canSeeCompanyWebsite } from "@/server/modules/companies/contact-access";

export async function getPublicCompany(
  db: PrismaClient,
  slug: string,
  viewerOrganizationId?: string | null,
) {
  const company = await db.organization.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      createdAt: true,
      profile: {
        select: { description: true, website: true, location: true },
      },
      offers: {
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          title: true,
          category: { select: { name: true, slug: true } },
        },
      },
      needs: {
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          title: true,
          category: { select: { name: true, slug: true } },
        },
      },
    },
  });

  if (!company?.profile) {
    return company;
  }

  const canSeeWebsite = await canSeeCompanyWebsite(
    db,
    viewerOrganizationId,
    company.id,
  );

  return {
    ...company,
    profile: {
      ...company.profile,
      website: canSeeWebsite ? company.profile.website : null,
    },
  };
}
