import type { PrismaClient } from "@/generated/prisma/client";

export function getPublicCompany(db: PrismaClient, slug: string) {
  return db.organization.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      metadata: true,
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
}
