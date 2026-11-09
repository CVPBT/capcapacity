import { TRPCError } from "@trpc/server";
import type { PrismaClient } from "@/generated/prisma/client";

// Limites do plano gratuito (D31, docs/08 §10).
// Uma publicação arquivada liberta quota; rascunhos e pausadas contam.
export const FREE_PLAN_LIMITS = {
  listingsPerKind: 3,
  contactUnlocksPerMonth: 5,
} as const;

export type ListingKind = "offer" | "need";

export function startOfMonth(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

export function startOfNextMonth(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
}

export async function assertListingQuota(args: {
  db: PrismaClient;
  organizationId: string;
  kind: ListingKind;
}): Promise<void> {
  const { db, organizationId, kind } = args;

  const used =
    kind === "offer"
      ? await db.offer.count({
          where: { organizationId, status: { not: "ARCHIVED" } },
        })
      : await db.need.count({
          where: { organizationId, status: { not: "ARCHIVED" } },
        });

  if (used >= FREE_PLAN_LIMITS.listingsPerKind) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        kind === "offer"
          ? `Limite do plano gratuito: ${FREE_PLAN_LIMITS.listingsPerKind} ofertas. Arquiva uma oferta para criar outra.`
          : `Limite do plano gratuito: ${FREE_PLAN_LIMITS.listingsPerKind} necessidades. Arquiva uma necessidade para criar outra.`,
    });
  }
}
