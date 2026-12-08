import { TRPCError } from "@trpc/server";
import type { PrismaClient } from "@/generated/prisma/client";
import { requireActiveContract } from "@/server/modules/contracts/service";
import { assertCanWriteManagedDeals } from "@/server/modules/deals/access";
import { isUniqueConstraintError } from "@/server/modules/deals/errors";
import { logger } from "@/server/platform/logger";

type Db = PrismaClient;

/** Reputação só é pública a partir deste número de avaliações. */
export const FEEDBACK_PUBLICATION_THRESHOLD = 3;
export const FEEDBACK_COMMENT_MAX_LENGTH = 1000;

const MAX_PENDING_LIST_SIZE = 100;

export type SubmitFeedbackInput = {
  overall: number;
  communication?: number | null;
  quality?: number | null;
  timeliness?: number | null;
  wouldRecommend?: boolean | null;
  comment?: string | null;
};

export type SubmittedFeedback = {
  id: string;
  introductionId: string;
  subjectOrganizationId: string;
  createdAt: Date;
};

export type IntroductionFeedbackState = {
  viewerSubmitted: boolean;
};

export type FeedbackDimensionAverages = {
  communication: number | null;
  quality: number | null;
  timeliness: number | null;
};

export type CompanyFeedbackSummary = {
  organizationId: string;
  count: number;
  published: boolean;
  /** Null until the publication threshold is met. */
  averageOverall: number | null;
  dimensions: FeedbackDimensionAverages;
};

export type PendingFeedbackItem = {
  introductionId: string;
  direction: "inbox" | "outbox";
  subjectOrganizationId: string;
  counterpart: { id: string; name: string; slug: string };
  listing: { kind: "offer" | "need"; id: string; title: string } | null;
  updatedAt: Date;
};

function assertRating(value: number, field: string): number {
  if (!Number.isInteger(value) || value < 1 || value > 5) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `A classificação de ${field} tem de ser um inteiro entre 1 e 5.`,
    });
  }

  return value;
}

function optionalRating(
  value: number | null | undefined,
  field: string,
): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  return assertRating(value, field);
}

function normalizeComment(comment: string | null | undefined): string | null {
  const trimmed = comment?.trim() ?? "";

  if (!trimmed) {
    return null;
  }

  if (trimmed.length > FEEDBACK_COMMENT_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `O comentário não pode exceder ${FEEDBACK_COMMENT_MAX_LENGTH} caracteres.`,
    });
  }

  return trimmed;
}

function roundAverage(value: number | null): number | null {
  if (value === null) {
    return null;
  }

  return Math.round(value * 10) / 10;
}

/**
 * Regista o feedback de uma organização sobre a contraparte de uma introdução
 * aceite. O autor nunca escolhe o sujeito: este é sempre a outra parte da
 * introdução, o que impede feedback sobre empresas com quem não houve contacto.
 */
export async function submitFeedback(args: {
  db: Db;
  organizationId: string;
  userId: string;
  role: string;
  introductionId: string;
  input: SubmitFeedbackInput;
}): Promise<SubmittedFeedback> {
  const { db, organizationId, userId, role, introductionId, input } = args;

  assertCanWriteManagedDeals(role);
  await requireActiveContract(db, organizationId);

  const introduction = await db.introduction.findUnique({
    where: { id: introductionId },
    select: {
      id: true,
      fromOrganizationId: true,
      toOrganizationId: true,
      status: true,
      contactRevealedAt: true,
    },
  });

  // Não revelar a existência de introduções de outras organizações.
  if (
    !introduction ||
    (introduction.fromOrganizationId !== organizationId &&
      introduction.toOrganizationId !== organizationId)
  ) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  if (introduction.status !== "ACCEPTED" || !introduction.contactRevealedAt) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Só é possível avaliar contactos com os contactos revelados.",
    });
  }

  const subjectOrganizationId =
    introduction.fromOrganizationId === organizationId
      ? introduction.toOrganizationId
      : introduction.fromOrganizationId;

  if (subjectOrganizationId === organizationId) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Não é possível avaliar a própria organização.",
    });
  }

  const existing = await db.opportunityFeedback.findUnique({
    where: {
      introductionId_authorOrganizationId: {
        introductionId,
        authorOrganizationId: organizationId,
      },
    },
    select: { id: true },
  });

  if (existing) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Já submeteu feedback para este contacto.",
    });
  }

  const overall = assertRating(input.overall, "avaliação geral");
  const communication = optionalRating(input.communication, "comunicação");
  const quality = optionalRating(input.quality, "qualidade");
  const timeliness = optionalRating(input.timeliness, "prazos");
  const comment = normalizeComment(input.comment);

  let feedback: {
    id: string;
    introductionId: string;
    subjectOrganizationId: string;
    createdAt: Date;
  };

  try {
    feedback = await db.opportunityFeedback.create({
      data: {
        introductionId,
        authorOrganizationId: organizationId,
        subjectOrganizationId,
        overall,
        communication,
        quality,
        timeliness,
        wouldRecommend: input.wouldRecommend ?? null,
        comment,
      },
      select: {
        id: true,
        introductionId: true,
        subjectOrganizationId: true,
        createdAt: true,
      },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "Já submeteu feedback para este contacto.",
      });
    }

    throw error;
  }

  logger.info("feedback.submitted", {
    feedbackId: feedback.id,
    introductionId,
    authorOrganizationId: organizationId,
    subjectOrganizationId,
    actorUserId: userId,
  });

  return feedback;
}

/**
 * Devolve, por introdução, se a organização do utilizador já avaliou. É
 * carregado em lote para a lista de negócios não fazer N+1 por cartão.
 */
export async function getIntroductionFeedbackState(
  db: Db,
  organizationId: string,
  introductionIds: string[],
): Promise<Map<string, IntroductionFeedbackState>> {
  const ids = [...new Set(introductionIds)];
  const state = new Map<string, IntroductionFeedbackState>(
    ids.map((id) => [id, { viewerSubmitted: false }]),
  );

  if (ids.length === 0) {
    return state;
  }

  const feedback = await db.opportunityFeedback.findMany({
    where: {
      introductionId: { in: ids },
      authorOrganizationId: organizationId,
    },
    select: { introductionId: true },
  });

  for (const entry of feedback) {
    state.set(entry.introductionId, { viewerSubmitted: true });
  }

  return state;
}

/**
 * Agregado público de reputação. Abaixo do limite de publicações devolve
 * apenas a contagem e `published: false`; as médias não são sequer expostas
 * para que nenhum consumidor as possa mostrar por engano.
 */
export async function getCompanyFeedbackSummary(
  db: Db,
  organizationId: string,
): Promise<CompanyFeedbackSummary> {
  const aggregate = await db.opportunityFeedback.aggregate({
    where: { subjectOrganizationId: organizationId },
    _count: { _all: true },
    _avg: {
      overall: true,
      communication: true,
      quality: true,
      timeliness: true,
    },
  });

  const count = aggregate._count._all;
  const published = count >= FEEDBACK_PUBLICATION_THRESHOLD;

  return {
    organizationId,
    count,
    published,
    averageOverall: published ? roundAverage(aggregate._avg.overall) : null,
    dimensions: {
      communication: published
        ? roundAverage(aggregate._avg.communication)
        : null,
      quality: published ? roundAverage(aggregate._avg.quality) : null,
      timeliness: published ? roundAverage(aggregate._avg.timeliness) : null,
    },
  };
}

/**
 * Contactos aceites em que a organização ainda não deixou feedback. Serve o
 * aviso in-app na página de negócios; não há lembretes por email na Fase 1.
 */
export async function listPendingFeedback(
  db: Db,
  organizationId: string,
): Promise<PendingFeedbackItem[]> {
  await requireActiveContract(db, organizationId);

  const records = await db.introduction.findMany({
    where: {
      status: "ACCEPTED",
      contactRevealedAt: { not: null },
      OR: [
        { fromOrganizationId: organizationId },
        { toOrganizationId: organizationId },
      ],
      feedback: { none: { authorOrganizationId: organizationId } },
    },
    select: {
      id: true,
      fromOrganizationId: true,
      toOrganizationId: true,
      updatedAt: true,
      offer: { select: { id: true, title: true } },
      need: { select: { id: true, title: true } },
      fromOrganization: { select: { id: true, name: true, slug: true } },
      toOrganization: { select: { id: true, name: true, slug: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: MAX_PENDING_LIST_SIZE,
  });

  return records.map((record) => {
    const isFrom = record.fromOrganizationId === organizationId;
    const counterpart = isFrom
      ? record.toOrganization
      : record.fromOrganization;
    const listing = record.offer
      ? {
          kind: "offer" as const,
          id: record.offer.id,
          title: record.offer.title,
        }
      : record.need
        ? {
            kind: "need" as const,
            id: record.need.id,
            title: record.need.title,
          }
        : null;

    return {
      introductionId: record.id,
      direction: isFrom ? "outbox" : "inbox",
      subjectOrganizationId: counterpart.id,
      counterpart,
      listing,
      updatedAt: record.updatedAt,
    };
  });
}
