import { TRPCError } from "@trpc/server";
import type {
  Prisma,
  PrismaClient,
  ReviewRole,
} from "@/generated/prisma/client";
import {
  assertCanWriteManagedDeals,
  dealRoleForOrganization,
} from "@/server/modules/deals/access";
import { isUniqueConstraintError } from "@/server/modules/deals/errors";
import { appendDealEvent } from "@/server/modules/deals/events";
import { canReviewDeal } from "@/server/modules/deals/state";

type Db = PrismaClient;

export type ReviewDto = {
  id: string;
  dealId: string;
  authorOrganizationId: string;
  subjectOrganizationId: string;
  role: ReviewRole;
  rating: number;
  comment: string | null;
  reply: string | null;
  publishedAt: Date;
  repliedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export function toReviewDto(review: ReviewDto): ReviewDto {
  return {
    id: review.id,
    dealId: review.dealId,
    authorOrganizationId: review.authorOrganizationId,
    subjectOrganizationId: review.subjectOrganizationId,
    role: review.role,
    rating: review.rating,
    comment: review.comment,
    reply: review.reply,
    publishedAt: review.publishedAt,
    repliedAt: review.repliedAt,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

export async function createReview(args: {
  db: Db;
  organizationId: string;
  userId: string;
  role: string;
  input: { dealId: string; rating: number; comment?: string };
}): Promise<ReviewDto> {
  const { db, organizationId, userId, role, input } = args;
  assertCanWriteManagedDeals(role);

  const deal = await db.deal.findFirst({
    where: {
      id: input.dealId,
      OR: [
        { buyerOrganizationId: organizationId },
        { supplierOrganizationId: organizationId },
      ],
    },
    select: {
      id: true,
      status: true,
      buyerOrganizationId: true,
      supplierOrganizationId: true,
    },
  });

  if (!deal) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  if (!canReviewDeal(deal.status)) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Só é possível avaliar um negócio depois de este ser concluído.",
    });
  }

  const dealRole = dealRoleForOrganization(deal, organizationId);

  if (!dealRole) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  const existing = await db.review.findUnique({
    where: {
      dealId_authorOrganizationId: {
        dealId: deal.id,
        authorOrganizationId: organizationId,
      },
    },
    select: { id: true },
  });

  if (existing) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Esta organização já avaliou o negócio.",
    });
  }

  const subjectOrganizationId =
    dealRole === "buyer"
      ? deal.supplierOrganizationId
      : deal.buyerOrganizationId;
  const reviewRole: ReviewRole = dealRole === "buyer" ? "BUYER" : "SUPPLIER";

  try {
    const review = await db.$transaction(async (tx) => {
      const created = await tx.review.create({
        data: {
          dealId: deal.id,
          authorOrganizationId: organizationId,
          subjectOrganizationId,
          role: reviewRole,
          rating: input.rating,
          comment: input.comment?.trim() || null,
          // Publicação explícita: a review só fica publicada quando o serviço
          // confirma que o negócio está concluído.
          publishedAt: new Date(),
        },
      });

      await appendDealEvent(tx, {
        dealId: deal.id,
        type: "REVIEW_CREATED",
        actorUserId: userId,
        actorOrganizationId: organizationId,
        payload: {
          reviewId: created.id,
          authorOrganizationId: organizationId,
          subjectOrganizationId,
          role: reviewRole,
          rating: input.rating,
        } satisfies Prisma.InputJsonObject,
      });

      return created;
    });

    return toReviewDto(review);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "Esta organização já avaliou o negócio.",
      });
    }

    throw error;
  }
}
