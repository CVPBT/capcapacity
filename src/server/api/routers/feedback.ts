import { z } from "zod";
import {
  organizationProcedure,
  protectedProcedure,
  router,
} from "@/server/api/trpc";
import {
  FEEDBACK_COMMENT_MAX_LENGTH,
  getCompanyFeedbackSummary,
  getOwnFeedbackOverview,
  getPendingFeedbackCount,
  listPendingFeedback,
  submitFeedback,
} from "@/server/modules/feedback/service";

const idSchema = z.string().min(1);
const ratingSchema = z.number().int().min(1).max(5);

const submitInput = z.object({
  introductionId: idSchema,
  overall: ratingSchema,
  communication: ratingSchema.optional(),
  quality: ratingSchema.optional(),
  timeliness: ratingSchema.optional(),
  wouldRecommend: z.boolean().optional(),
  comment: z.string().trim().max(FEEDBACK_COMMENT_MAX_LENGTH).optional(),
});

export const feedbackRouter = router({
  submit: organizationProcedure.input(submitInput).mutation(({ ctx, input }) =>
    submitFeedback({
      db: ctx.db,
      organizationId: ctx.activeOrganizationId,
      userId: ctx.session.user.id,
      role: ctx.membership.role,
      introductionId: input.introductionId,
      input,
    }),
  ),

  // Agregado público de uma empresa: qualquer utilizador autenticado pode
  // consultar, mas nunca recebe autores, comentários ou avaliações isoladas.
  companySummary: protectedProcedure
    .input(z.object({ organizationId: idSchema }))
    .query(({ ctx, input }) =>
      getCompanyFeedbackSummary(ctx.db, input.organizationId),
    ),

  pending: organizationProcedure.query(({ ctx }) =>
    listPendingFeedback(ctx.db, ctx.activeOrganizationId),
  ),

  // Contagem para o aviso global. Devolve 0 quando ainda não há organização
  // ativa, em vez de rebentar o layout autenticado.
  pendingCount: protectedProcedure.query(({ ctx }) =>
    ctx.activeOrganizationId
      ? getPendingFeedbackCount(ctx.db, ctx.activeOrganizationId)
      : 0,
  ),

  // Visão privada da própria organização. Não exige contrato ativo para
  // consultar; só a submissão de feedback é que está limitada ao contrato.
  ownOverview: organizationProcedure.query(({ ctx }) =>
    getOwnFeedbackOverview(ctx.db, ctx.activeOrganizationId),
  ),
});
