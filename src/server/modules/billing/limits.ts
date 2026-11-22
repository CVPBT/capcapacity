import { TRPCError } from "@trpc/server";
import { Prisma } from "@/generated/prisma/client";

// Limites do plano gratuito (D31, docs/08 §10).
// Uma publicação arquivada liberta quota; rascunhos e pausadas contam.
export const FREE_PLAN_LIMITS = {
  listingsPerKind: 3,
  contactUnlocksPerMonth: 5,
} as const;

export type ListingKind = "offer" | "need";

export function listingQuotaErrorMessage(kind: ListingKind): string {
  return kind === "offer"
    ? `Limite do plano gratuito: ${FREE_PLAN_LIMITS.listingsPerKind} ofertas. Arquiva uma oferta para criar outra.`
    : `Limite do plano gratuito: ${FREE_PLAN_LIMITS.listingsPerKind} necessidades. Arquiva uma necessidade para criar outra.`;
}

export function startOfMonth(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

export function startOfNextMonth(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
}

/**
 * Verifica a quota dentro da transação de criação.
 *
 * O `SELECT ... FOR UPDATE` na organização serializa criações concorrentes do
 * mesmo tenant. Sem ele, duas transações podiam ler a mesma contagem e criar
 * ambas a quarta publicação. A transação tem de usar o mesmo `tx` para o lock,
 * a contagem e o insert.
 */
export async function assertListingQuota(args: {
  tx: Prisma.TransactionClient;
  organizationId: string;
  kind: ListingKind;
}): Promise<void> {
  const { tx, organizationId, kind } = args;

  await tx.$queryRaw(
    Prisma.sql`SELECT "id" FROM "organization" WHERE "id" = ${organizationId} FOR UPDATE`,
  );

  const used =
    kind === "offer"
      ? await tx.offer.count({
          where: { organizationId, status: { not: "ARCHIVED" } },
        })
      : await tx.need.count({
          where: { organizationId, status: { not: "ARCHIVED" } },
        });

  if (used >= FREE_PLAN_LIMITS.listingsPerKind) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: listingQuotaErrorMessage(kind),
    });
  }
}
