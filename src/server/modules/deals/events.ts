import { z } from "zod";
import type { DealEventType, Prisma } from "@/generated/prisma/client";

// Trilho de auditoria imutável. Os payloads só podem conter identificadores,
// estados e valores — nunca contactos, emails, telefones, mensagens ou
// comentários. O schema é fechado (`strict`) para que um novo evento não abra
// um canal de fuga por engano.

const scalar = z.union([z.string().max(500), z.number(), z.boolean()]);

const payloadSchemas = {
  DEAL_CREATED: z
    .object({
      amount: scalar,
      currency: scalar,
      commissionRate: scalar,
      commissionAmount: scalar,
      milestoneCount: scalar,
      creatorParty: scalar,
      creatorTermsAcceptedAt: scalar,
      termsVersion: scalar,
    })
    .strict(),
  TERMS_ACCEPTED: z
    .object({
      buyerOrganizationId: scalar,
      supplierOrganizationId: scalar,
      buyerTermsAcceptedAt: scalar,
      supplierTermsAcceptedAt: scalar,
      termsVersion: scalar,
      termsAcceptedAt: scalar,
    })
    .strict(),
  TERMS_ACCEPTED_BY_PARTY: z
    .object({
      party: scalar,
      organizationId: scalar,
      termsVersion: scalar,
      acceptedAt: scalar,
    })
    .strict(),
  CONTACT_REVEALED: z
    .object({
      contactRevealedAt: scalar,
      introductionId: scalar,
    })
    .strict(),
  MILESTONE_STATUS_CHANGED: z
    .object({
      milestoneId: scalar,
      action: scalar,
      from: scalar,
      to: scalar,
      dealStatus: scalar,
    })
    .strict(),
  PAYMENT_RECEIVED: z
    .object({
      milestoneId: scalar,
      amount: scalar,
      action: scalar,
      dealStatus: scalar,
    })
    .strict(),
  PAYMENT_RELEASED: z
    .object({
      milestoneId: scalar,
      amount: scalar,
      action: scalar,
      dealStatus: scalar,
    })
    .strict(),
  DEAL_STATUS_CHANGED: z
    .object({
      from: scalar,
      to: scalar,
    })
    .strict(),
  COMMISSION_INVOICED: z
    .object({
      invoiceId: scalar,
      number: scalar,
      amount: scalar,
      currency: scalar,
    })
    .strict(),
  REVIEW_CREATED: z
    .object({
      reviewId: scalar,
      authorOrganizationId: scalar,
      subjectOrganizationId: scalar,
      role: scalar,
      rating: scalar,
    })
    .strict(),
} satisfies Record<DealEventType, z.ZodType>;

export function parseDealEventPayload(
  type: DealEventType,
  payload: unknown,
): Prisma.InputJsonValue | undefined {
  if (payload === undefined) {
    return undefined;
  }

  const parsed = payloadSchemas[type].safeParse(payload);

  if (!parsed.success) {
    throw new Error(
      `Payload inválido para o evento ${type}: ${parsed.error.issues
        .map((issue) => issue.path.join(".") || "payload")
        .join(", ")}.`,
    );
  }

  return parsed.data as Prisma.InputJsonValue;
}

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
  const payload = parseDealEventPayload(args.type, args.payload);

  return tx.dealEvent.create({
    data: {
      dealId: args.dealId,
      type: args.type,
      actorUserId: args.actorUserId ?? null,
      actorOrganizationId: args.actorOrganizationId ?? null,
      payload,
    },
  });
}
