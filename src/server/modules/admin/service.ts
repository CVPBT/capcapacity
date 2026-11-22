import type { PrismaClient } from "@/generated/prisma/client";

type Db = PrismaClient;

export type AdminOverview = Awaited<ReturnType<typeof getAdminOverview>>;

type ListingKind = "offer" | "need";

export async function getAdminOverview(db: Db) {
  const [
    organizations,
    offers,
    needs,
    matches,
    contactUnlocks,
    activeOffers,
    activeNeeds,
    recentOffers,
    recentNeeds,
    recentModeration,
  ] = await Promise.all([
    db.organization.count(),
    db.offer.count(),
    db.need.count(),
    db.match.count(),
    db.matchAccess.count({ where: { accessType: "CONTACT" } }),
    db.offer.count({ where: { status: "ACTIVE" } }),
    db.need.count({ where: { status: "ACTIVE" } }),
    db.offer.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        status: true,
        createdAt: true,
        organization: { select: { name: true, slug: true } },
        category: { select: { name: true } },
      },
    }),
    db.need.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        status: true,
        createdAt: true,
        organization: { select: { name: true, slug: true } },
        category: { select: { name: true } },
      },
    }),
    db.moderationAction.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        adminEmail: true,
        entityKind: true,
        entityId: true,
        action: true,
        reason: true,
        createdAt: true,
      },
    }),
  ]);

  const recentListings = [
    ...recentOffers.map((offer) => ({
      ...offer,
      kind: "offer" as const,
    })),
    ...recentNeeds.map((need) => ({
      ...need,
      kind: "need" as const,
    })),
  ]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 8);

  return {
    organizations,
    offers,
    needs,
    matches,
    contactUnlocks,
    activeOffers,
    activeNeeds,
    recentListings,
    recentModeration,
  };
}

export type ModerationListing = {
  id: string;
  kind: ListingKind;
  title: string;
  status: string;
  createdAt: Date;
  organization: { name: string; slug: string };
  category: { name: string };
};

export async function listModerationListings(args: {
  db: Db;
  kind: "OFFER" | "NEED";
  status?: "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";
  query?: string;
  limit: number;
}): Promise<ModerationListing[]> {
  const { db, kind, status, query, limit } = args;
  const titleFilter = query
    ? {
        OR: [
          { title: { contains: query, mode: "insensitive" as const } },
          {
            organization: {
              name: { contains: query, mode: "insensitive" as const },
            },
          },
        ],
      }
    : {};

  if (kind === "OFFER") {
    const offers = await db.offer.findMany({
      where: { ...(status ? { status } : {}), ...titleFilter },
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        status: true,
        createdAt: true,
        organization: { select: { name: true, slug: true } },
        category: { select: { name: true } },
      },
    });

    return offers.map((offer) => ({ ...offer, kind: "offer" as const }));
  }

  const needs = await db.need.findMany({
    where: { ...(status ? { status } : {}), ...titleFilter },
    take: limit,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      status: true,
      createdAt: true,
      organization: { select: { name: true, slug: true } },
      category: { select: { name: true } },
    },
  });

  return needs.map((need) => ({ ...need, kind: "need" as const }));
}
