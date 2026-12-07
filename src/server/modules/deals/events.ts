import type { DealEventType, Prisma } from "@/generated/prisma/client";

// Trilho de auditoria imutável. Os payloads só podem conter identificadores,
// estados e valores — nunca contactos, emails ou telefones.

export type AppendDealEventArgs = {
  dealId: string;
  type: DealEventType;
  actorUserId?: string | null;
  actorOrganizationId?: string | null;
  payload?: Prisma.InputJsonValue;
};

export async function appendDealEvent(
  tx: Prisma.TransactionClient,
  args: AppendDealEventArgs,
) {
  return tx.dealEvent.create({
    data: {
      dealId: args.dealId,
      type: args.type,
      actorUserId: args.actorUserId ?? null,
      actorOrganizationId: args.actorOrganizationId ?? null,
      payload: args.payload,
    },
  });
}
