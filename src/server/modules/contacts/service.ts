import { TRPCError } from "@trpc/server";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { assertRole } from "@/server/api/trpc";
import {
  FREE_PLAN_LIMITS,
  startOfMonth,
  startOfNextMonth,
} from "@/server/modules/billing/limits";
import {
  type ScoringDefinition,
  scorePair,
} from "@/server/modules/matching/score";
import {
  hasProtectedContact,
  type ProtectedContact,
  parseProtectedContact,
} from "./parse";

type Db = PrismaClient | Prisma.TransactionClient;

export type ContactQuota = {
  used: number;
  limit: number;
  remaining: number;
  periodStart: string;
  resetsAt: string;
};

export type ContactPairInput = {
  offerId: string;
  needId: string;
};

export function pairKey(offerId: string, needId: string): string {
  return `${offerId}:${needId}`;
}

function activeAccessWhere(): Prisma.MatchAccessWhereInput {
  const now = new Date();

  return {
    accessType: "CONTACT",
    OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
  };
}

export async function getContactQuota(
  db: Db,
  organizationId: string,
): Promise<ContactQuota> {
  const now = new Date();
  const periodStart = startOfMonth(now);
  const resetsAt = startOfNextMonth(now);

  const used = await db.matchAccess.count({
    where: {
      organizationId,
      accessType: "CONTACT",
      grantedAt: { gte: periodStart },
    },
  });

  return {
    used,
    limit: FREE_PLAN_LIMITS.contactUnlocksPerMonth,
    remaining: Math.max(0, FREE_PLAN_LIMITS.contactUnlocksPerMonth - used),
    periodStart: periodStart.toISOString(),
    resetsAt: resetsAt.toISOString(),
  };
}

// Pares oferta/necessidade cujo contacto a organização já desbloqueou.
export async function getUnlockedPairs(
  db: Db,
  organizationId: string,
): Promise<Set<string>> {
  const accesses = await db.matchAccess.findMany({
    where: { organizationId, ...activeAccessWhere() },
    select: { match: { select: { offerId: true, needId: true } } },
  });

  return new Set(
    accesses.map((access) =>
      pairKey(access.match.offerId, access.match.needId),
    ),
  );
}

type PairContext = {
  offer: {
    id: string;
    organizationId: string;
    attributes: unknown;
    category: {
      attributeDefinitions: ScoringDefinition[];
    };
  };
  need: {
    id: string;
    organizationId: string;
    attributes: unknown;
  };
  counterpartOrganizationId: string;
  contact: ProtectedContact;
};

// Carrega o par e garante que é uma correspondência entre a organização atual
// e outra empresa (nunca entre duas publicações da mesma empresa).
async function loadPair(args: {
  db: Db;
  organizationId: string;
  offerId: string;
  needId: string;
}): Promise<PairContext> {
  const { db, organizationId, offerId, needId } = args;

  const [offer, need] = await Promise.all([
    db.offer.findFirst({
      where: { id: offerId, status: "ACTIVE" },
      select: {
        id: true,
        organizationId: true,
        categoryId: true,
        attributes: true,
        category: {
          select: {
            attributeDefinitions: {
              select: {
                key: true,
                name: true,
                dataType: true,
                unit: true,
                isRequired: true,
              },
            },
          },
        },
        organization: { select: { metadata: true } },
      },
    }),
    db.need.findFirst({
      where: { id: needId, status: "ACTIVE" },
      select: {
        id: true,
        organizationId: true,
        attributes: true,
        categoryId: true,
        organization: { select: { metadata: true } },
      },
    }),
  ]);

  if (!offer || !need) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  if (offer.categoryId !== need.categoryId) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "As publicações não pertencem à mesma categoria.",
    });
  }

  const ownOffer = offer.organizationId === organizationId;
  const ownNeed = need.organizationId === organizationId;

  if (ownOffer === ownNeed) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Só podes desbloquear contactos de outra empresa.",
    });
  }

  const counterpartOrganization = ownOffer
    ? need.organization
    : offer.organization;

  return {
    offer: {
      id: offer.id,
      organizationId: offer.organizationId,
      attributes: offer.attributes,
      category: {
        attributeDefinitions: offer.category
          .attributeDefinitions as ScoringDefinition[],
      },
    },
    need: {
      id: need.id,
      organizationId: need.organizationId,
      attributes: need.attributes,
    },
    counterpartOrganizationId: ownOffer
      ? need.organizationId
      : offer.organizationId,
    contact: parseProtectedContact(counterpartOrganization.metadata),
  };
}

async function findActiveAccess(args: {
  db: Db;
  organizationId: string;
  offerId: string;
  needId: string;
}) {
  return args.db.matchAccess.findFirst({
    where: {
      organizationId: args.organizationId,
      ...activeAccessWhere(),
      match: { offerId: args.offerId, needId: args.needId },
    },
    select: { id: true },
  });
}

// Devolve o contacto apenas se já existir acesso válido. Não consome quota.
export async function getContactForPair(args: {
  db: Db;
  organizationId: string;
  offerId: string;
  needId: string;
}): Promise<{ contact: ProtectedContact; quota: ContactQuota }> {
  const pair = await loadPair(args);
  const access = await findActiveAccess(args);

  if (!access) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Desbloqueia o contacto antes de o consultares.",
    });
  }

  return {
    contact: pair.contact,
    quota: await getContactQuota(args.db, args.organizationId),
  };
}

// Desbloqueia o contacto de forma idempotente: repetir não duplica o acesso
// nem volta a consumir quota.
export async function unlockContact(args: {
  db: PrismaClient;
  organizationId: string;
  role: string;
  offerId: string;
  needId: string;
}): Promise<{ contact: ProtectedContact; quota: ContactQuota }> {
  const { db, organizationId, role, offerId, needId } = args;
  assertRole(role, ["owner", "admin", "member"]);

  const pair = await loadPair({ db, organizationId, offerId, needId });

  if (!hasProtectedContact(pair.contact)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Esta empresa ainda não tem contactos disponíveis.",
    });
  }

  return db.$transaction(async (tx) => {
    const existing = await findActiveAccess({
      db: tx,
      organizationId,
      offerId,
      needId,
    });

    if (existing) {
      return {
        contact: pair.contact,
        quota: await getContactQuota(tx, organizationId),
      };
    }

    const quota = await getContactQuota(tx, organizationId);

    if (quota.remaining <= 0) {
      throw new TRPCError({
        code: "TOO_MANY_REQUESTS",
        message: `Atingiste o limite de ${quota.limit} desbloqueios de contacto este mês.`,
      });
    }

    const score = scorePair(
      { attributes: pair.offer.attributes },
      { attributes: pair.need.attributes },
      pair.offer.category.attributeDefinitions,
    );

    if (!score) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Este par já não é uma correspondência válida.",
      });
    }

    const match = await tx.match.upsert({
      where: { offerId_needId: { offerId, needId } },
      update: {
        compatibilityScore: score.compatibilityScore,
        coverageScore: score.coverageScore,
        confidenceScore: score.confidenceScore,
        explanation: score.explanation as unknown as Prisma.InputJsonValue,
        calculatedAt: new Date(),
      },
      create: {
        offerId,
        needId,
        compatibilityScore: score.compatibilityScore,
        coverageScore: score.coverageScore,
        confidenceScore: score.confidenceScore,
        explanation: score.explanation as unknown as Prisma.InputJsonValue,
      },
    });

    await tx.matchAccess.upsert({
      where: {
        matchId_organizationId_accessType: {
          matchId: match.id,
          organizationId,
          accessType: "CONTACT",
        },
      },
      update: { expiresAt: null },
      create: {
        matchId: match.id,
        organizationId,
        accessType: "CONTACT",
      },
    });

    return {
      contact: pair.contact,
      quota: await getContactQuota(tx, organizationId),
    };
  });
}
