import { TRPCError } from "@trpc/server";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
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

/** Projeção compacta usada nos cartões e no detalhe das listagens. */
export type PublicReputation = {
  /** Null until the publication threshold is met. */
  average: number | null;
  count: number;
  published: boolean;
};

/** Projeção usada nos painéis públicos de empresa e de correspondência. */
export type PublicReputationSummary = PublicReputation & {
  dimensions: FeedbackDimensionAverages;
};

/** Contagem de avaliações recebidas por classificação (1–5). */
export type FeedbackDistributionEntry = {
  rating: number;
  count: number;
};

/** Feedback que a própria organização submeteu, visível apenas para ela. */
export type OwnAuthoredFeedback = {
  id: string;
  overall: number;
  communication: number | null;
  quality: number | null;
  timeliness: number | null;
  comment: string | null;
  createdAt: Date;
  subject: { id: string; name: string; slug: string };
  listing: { kind: "offer" | "need"; id: string; title: string } | null;
};

export type OwnFeedbackOverview = {
  /** Agregado recebido; nunca inclui autores nem comentários. */
  summary: CompanyFeedbackSummary;
  distribution: FeedbackDistributionEntry[];
  authored: OwnAuthoredFeedback[];
};

export type PendingFeedbackItem = {
  introductionId: string;
  direction: "inbox" | "outbox";
  subjectOrganizationId: string;
  counterpart: { id: string; name: string; slug: string };
  listing: { kind: "offer" | "need"; id: string; title: string } | null;
  updatedAt: Date;
};

export const ADMIN_FEEDBACK_PAGE_SIZE = 25;
const MAX_ADMIN_FEEDBACK_PAGE_SIZE = 100;

export type AdminFeedbackOrganization = {
  id: string;
  name: string;
  slug: string;
};

/** Registo interno de moderação, com autor, sujeito e comentário privado. */
export type AdminFeedbackItem = {
  id: string;
  introductionId: string;
  overall: number;
  communication: number | null;
  quality: number | null;
  timeliness: number | null;
  wouldRecommend: boolean | null;
  comment: string | null;
  createdAt: Date;
  authorOrganization: AdminFeedbackOrganization;
  subjectOrganization: AdminFeedbackOrganization;
};

export type AdminFeedbackFilters = {
  /** Nome ou slug do autor ou do sujeito. */
  organization?: string | null;
  /** Classificação geral exata. Valores fora do intervalo 1-5 são ignorados. */
  rating?: number | null;
  page?: number;
  pageSize?: number;
};

export type AdminFeedbackPage = {
  items: AdminFeedbackItem[];
  total: number;
  page: number;
  pageSize: number;
  /** Zero quando não existe feedback para os filtros. */
  pageCount: number;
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
      dealReport: { select: { id: true } },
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

  const isClosedDeal =
    introduction.status === "CANCELLED" ||
    (introduction.status === "ACCEPTED" && introduction.dealReport !== null);

  if (!isClosedDeal || !introduction.contactRevealedAt) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Só é possível avaliar após o fecho do negócio.",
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

function emptyFeedbackSummary(organizationId: string): CompanyFeedbackSummary {
  return {
    organizationId,
    count: 0,
    published: false,
    averageOverall: null,
    dimensions: {
      communication: null,
      quality: null,
      timeliness: null,
    },
  };
}

/**
 * Agregados públicos de reputação para vários anunciantes numa única query.
 * Abaixo do mínimo de avaliações devolve apenas a contagem e `published:
 * false`; as médias não são sequer expostas para que nenhum consumidor as
 * possa mostrar por engano.
 */
export async function getCompanyFeedbackSummaries(
  db: Db,
  organizationIds: string[],
): Promise<Map<string, CompanyFeedbackSummary>> {
  const ids = [...new Set(organizationIds)];
  const summaries = new Map(ids.map((id) => [id, emptyFeedbackSummary(id)]));

  if (ids.length === 0) {
    return summaries;
  }

  const grouped = await db.opportunityFeedback.groupBy({
    by: ["subjectOrganizationId"],
    where: { subjectOrganizationId: { in: ids } },
    _count: { _all: true },
    _avg: {
      overall: true,
      communication: true,
      quality: true,
      timeliness: true,
    },
  });

  for (const row of grouped) {
    const count = row._count._all;
    const published = count >= FEEDBACK_PUBLICATION_THRESHOLD;

    summaries.set(row.subjectOrganizationId, {
      organizationId: row.subjectOrganizationId,
      count,
      published,
      averageOverall: published ? roundAverage(row._avg.overall) : null,
      dimensions: {
        communication: published ? roundAverage(row._avg.communication) : null,
        quality: published ? roundAverage(row._avg.quality) : null,
        timeliness: published ? roundAverage(row._avg.timeliness) : null,
      },
    });
  }

  return summaries;
}

/**
 * Agregado público de reputação de uma organização. Reutiliza o caminho em
 * lote para garantir exatamente as mesmas regras e arredondamentos.
 */
export async function getCompanyFeedbackSummary(
  db: Db,
  organizationId: string,
): Promise<CompanyFeedbackSummary> {
  const summaries = await getCompanyFeedbackSummaries(db, [organizationId]);

  return summaries.get(organizationId) ?? emptyFeedbackSummary(organizationId);
}

/** Converte o agregado interno na projeção pública mínima dos cartões. */
export function toPublicReputation(
  summary: CompanyFeedbackSummary | undefined,
): PublicReputation {
  return {
    average: summary?.averageOverall ?? null,
    count: summary?.count ?? 0,
    published: summary?.published ?? false,
  };
}

/** Agregado público com dimensões, para os painéis de reputação. */
export function toPublicReputationSummary(
  summary: CompanyFeedbackSummary | undefined,
): PublicReputationSummary {
  return {
    ...toPublicReputation(summary),
    dimensions: summary?.dimensions ?? {
      communication: null,
      quality: null,
      timeliness: null,
    },
  };
}

/**
 * Reputações de várias organizações numa única query. Usado pelos cartões e
 * pelo matching para não introduzir N+1.
 */
export async function getPublicReputations(
  db: Db,
  organizationIds: string[],
): Promise<Map<string, PublicReputationSummary>> {
  const summaries = await getCompanyFeedbackSummaries(db, organizationIds);
  const reputations = new Map<string, PublicReputationSummary>();

  for (const [organizationId, summary] of summaries) {
    reputations.set(organizationId, toPublicReputationSummary(summary));
  }

  return reputations;
}

/**
 * Contactos fechados (cancelados ou com negócio reportado) em que a
 * organização ainda não deixou feedback. Não há lembretes por email na Fase 1.
 */
export async function listPendingFeedback(
  db: Db,
  organizationId: string,
): Promise<PendingFeedbackItem[]> {
  await requireActiveContract(db, organizationId);

  const records = await db.introduction.findMany({
    where: {
      contactRevealedAt: { not: null },
      OR: [
        { fromOrganizationId: organizationId },
        { toOrganizationId: organizationId },
      ],
      AND: [
        {
          OR: [{ status: "CANCELLED" }, { dealReport: { isNot: null } }],
        },
        { feedback: { none: { authorOrganizationId: organizationId } } },
      ],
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

/**
 * Contagem leve usada pelo aviso global. Não exige contrato ativo para não
 * bloquear o layout autenticado; a autorização é a da organização ativa.
 */
export function getPendingFeedbackCount(
  db: Db,
  organizationId: string,
): Promise<number> {
  return db.introduction.count({
    where: {
      contactRevealedAt: { not: null },
      OR: [
        { fromOrganizationId: organizationId },
        { toOrganizationId: organizationId },
      ],
      AND: [
        { OR: [{ status: "CANCELLED" }, { dealReport: { isNot: null } }] },
        { feedback: { none: { authorOrganizationId: organizationId } } },
      ],
    },
  });
}

/**
 * Visão privada da própria organização: agregado recebido, distribuição por
 * classificação e feedback que ela própria submeteu. Nunca devolve autores,
 * comentários recebidos nem avaliações individuais sobre a empresa.
 */
export async function getOwnFeedbackOverview(
  db: Db,
  organizationId: string,
): Promise<OwnFeedbackOverview> {
  const [summary, grouped, authoredRows] = await Promise.all([
    getCompanyFeedbackSummary(db, organizationId),
    db.opportunityFeedback.groupBy({
      by: ["overall"],
      where: { subjectOrganizationId: organizationId },
      _count: { _all: true },
    }),
    db.opportunityFeedback.findMany({
      where: { authorOrganizationId: organizationId },
      select: {
        id: true,
        overall: true,
        communication: true,
        quality: true,
        timeliness: true,
        comment: true,
        createdAt: true,
        subjectOrganization: {
          select: { id: true, name: true, slug: true },
        },
        introduction: {
          select: {
            offer: { select: { id: true, title: true } },
            need: { select: { id: true, title: true } },
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
    }),
  ]);

  const counts = new Map(
    grouped.map((row) => [row.overall, row._count._all] as const),
  );
  // Abaixo do limite, a distribuição também não sai do servidor: com 1 ou 2
  // avaliações, a contagem por estrela revelaria a classificação individual.
  const distribution = [1, 2, 3, 4, 5].map((rating) => ({
    rating,
    count: summary.published ? (counts.get(rating) ?? 0) : 0,
  }));

  return {
    summary,
    distribution,
    authored: authoredRows.map((row) => {
      const listing = row.introduction.offer
        ? {
            kind: "offer" as const,
            id: row.introduction.offer.id,
            title: row.introduction.offer.title,
          }
        : row.introduction.need
          ? {
              kind: "need" as const,
              id: row.introduction.need.id,
              title: row.introduction.need.title,
            }
          : null;

      return {
        id: row.id,
        overall: row.overall,
        communication: row.communication,
        quality: row.quality,
        timeliness: row.timeliness,
        comment: row.comment,
        createdAt: row.createdAt,
        subject: row.subjectOrganization,
        listing,
      };
    }),
  };
}

const adminFeedbackSelect = {
  id: true,
  introductionId: true,
  overall: true,
  communication: true,
  quality: true,
  timeliness: true,
  wouldRecommend: true,
  comment: true,
  createdAt: true,
  authorOrganization: { select: { id: true, name: true, slug: true } },
  subjectOrganization: { select: { id: true, name: true, slug: true } },
} as const satisfies Prisma.OpportunityFeedbackSelect;

function normalizeAdminPage(page: number | undefined): number {
  if (page === undefined || !Number.isFinite(page)) {
    return 1;
  }

  return Math.max(1, Math.floor(page));
}

function normalizeAdminPageSize(pageSize: number | undefined): number {
  if (pageSize === undefined || !Number.isFinite(pageSize)) {
    return ADMIN_FEEDBACK_PAGE_SIZE;
  }

  return Math.min(
    MAX_ADMIN_FEEDBACK_PAGE_SIZE,
    Math.max(1, Math.floor(pageSize)),
  );
}

function buildAdminFeedbackWhere(
  filters: AdminFeedbackFilters,
): Prisma.OpportunityFeedbackWhereInput {
  const organization = filters.organization?.trim();
  const rating = filters.rating;
  const validRating =
    typeof rating === "number" &&
    Number.isInteger(rating) &&
    rating >= 1 &&
    rating <= 5;

  return {
    ...(validRating ? { overall: rating } : {}),
    ...(organization
      ? {
          OR: [
            {
              authorOrganization: {
                name: { contains: organization, mode: "insensitive" },
              },
            },
            {
              authorOrganization: {
                slug: { contains: organization, mode: "insensitive" },
              },
            },
            {
              subjectOrganization: {
                name: { contains: organization, mode: "insensitive" },
              },
            },
            {
              subjectOrganization: {
                slug: { contains: organization, mode: "insensitive" },
              },
            },
          ],
        }
      : {}),
  };
}

/**
 * Lista o feedback para inspeção de moderação. Inclui o comentário privado e
 * as organizações autor/sujeito, mas nunca metadados de contacto dos membros.
 * A autorização pertence à página `/admin` (allowlist verificada no servidor).
 */
export async function listFeedbackForAdmin(
  db: Db,
  filters: AdminFeedbackFilters = {},
): Promise<AdminFeedbackPage> {
  const requestedPage = normalizeAdminPage(filters.page);
  const pageSize = normalizeAdminPageSize(filters.pageSize);
  const where = buildAdminFeedbackWhere(filters);

  const total = await db.opportunityFeedback.count({ where });
  const pageCount = Math.ceil(total / pageSize);
  const page = pageCount === 0 ? 1 : Math.min(requestedPage, pageCount);

  const items = await db.opportunityFeedback.findMany({
    where,
    select: adminFeedbackSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  return { items, total, page, pageSize, pageCount };
}

/**
 * Detalhe interno de um registo de feedback. Mantém a mesma projeção da
 * listagem: sem emails, membros ou outros metadados de contacto.
 */
export async function getFeedbackForAdmin(
  db: Db,
  feedbackId: string,
): Promise<AdminFeedbackItem | null> {
  return db.opportunityFeedback.findUnique({
    where: { id: feedbackId },
    select: adminFeedbackSelect,
  });
}
