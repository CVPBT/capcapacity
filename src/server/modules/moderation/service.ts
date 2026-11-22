import { TRPCError } from "@trpc/server";
import type { PrismaClient } from "@/generated/prisma/client";

type Db = PrismaClient;
type EntityKind = "OFFER" | "NEED";

export type ArchiveListingResult = {
  action: {
    id: string;
    adminUserId: string;
    adminEmail: string;
    entityKind: EntityKind;
    entityId: string;
    action: "ARCHIVE";
    reason: string;
    createdAt: Date;
  };
  alreadyArchived: boolean;
};

// Arquiva uma publicação e registra a ação na auditoria. Arquivar é idempotente:
// repetir o pedido devolve o registo existente e não cria duplicados. O status
// e a auditoria são escritos na mesma transação.
export async function archiveListing(args: {
  db: Db;
  adminUserId: string;
  adminEmail: string;
  kind: EntityKind;
  entityId: string;
  reason: string;
}): Promise<ArchiveListingResult> {
  const { db, adminUserId, adminEmail, kind, entityId, reason } = args;
  const trimmedReason = reason.trim();

  if (trimmedReason.length < 3) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "MODERATION_REASON_REQUIRED",
    });
  }

  return db.$transaction(async (tx) => {
    let alreadyArchived = false;

    if (kind === "OFFER") {
      const offer = await tx.offer.findUnique({
        where: { id: entityId },
        select: { id: true, status: true },
      });

      if (!offer) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "MODERATION_ENTITY_NOT_FOUND",
        });
      }

      alreadyArchived = offer.status === "ARCHIVED";

      if (!alreadyArchived) {
        await tx.offer.update({
          where: { id: entityId },
          data: { status: "ARCHIVED" },
        });
      }
    } else {
      const need = await tx.need.findUnique({
        where: { id: entityId },
        select: { id: true, status: true },
      });

      if (!need) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "MODERATION_ENTITY_NOT_FOUND",
        });
      }

      alreadyArchived = need.status === "ARCHIVED";

      if (!alreadyArchived) {
        await tx.need.update({
          where: { id: entityId },
          data: { status: "ARCHIVED" },
        });
      }
    }

    const action = await tx.moderationAction.upsert({
      where: {
        entityKind_entityId_action: {
          entityKind: kind,
          entityId,
          action: "ARCHIVE",
        },
      },
      update: {},
      create: {
        adminUserId,
        adminEmail,
        entityKind: kind,
        entityId,
        action: "ARCHIVE",
        reason: trimmedReason,
      },
      select: {
        id: true,
        adminUserId: true,
        adminEmail: true,
        entityKind: true,
        entityId: true,
        action: true,
        reason: true,
        createdAt: true,
      },
    });

    return { action, alreadyArchived };
  });
}

export function listModerationHistory(args: {
  db: Db;
  entityKind?: EntityKind;
  entityId?: string;
  limit: number;
}) {
  return args.db.moderationAction.findMany({
    where: {
      ...(args.entityKind ? { entityKind: args.entityKind } : {}),
      ...(args.entityId ? { entityId: args.entityId } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: args.limit,
    select: {
      id: true,
      adminUserId: true,
      adminEmail: true,
      entityKind: true,
      entityId: true,
      action: true,
      reason: true,
      createdAt: true,
    },
  });
}
