import { z } from "zod";
import { organizationProcedure, router } from "@/server/api/trpc";
import {
  CURRENT_TERMS_VERSION,
  requireActiveContract,
} from "@/server/modules/contracts/service";
import {
  acceptIntroduction,
  cancelIntroduction,
  declineIntroduction,
  getIntroduction,
  getIntroductionRequestContext,
  listIntroductions,
  requestIntroduction,
} from "@/server/modules/deals/intro";

const idSchema = z.string().min(1);
const termsVersionSchema = z.string().trim().min(1).max(50);
const introductionStatusSchema = z.enum([
  "REQUESTED",
  "ACCEPTED",
  "DECLINED",
  "EXPIRED",
  "CANCELLED",
]);

const exactlyOneTarget = (value: { offerId?: string; needId?: string }) =>
  Number(Boolean(value.offerId)) + Number(Boolean(value.needId)) === 1;

const targetListingInput = z
  .object({
    offerId: idSchema.optional(),
    needId: idSchema.optional(),
  })
  .refine(exactlyOneTarget, {
    message: "Indique exatamente uma oferta ou uma necessidade.",
  });

const requestInput = z
  .object({
    offerId: idSchema.optional(),
    needId: idSchema.optional(),
    message: z.string().trim().min(1).max(1000).optional(),
    // O contrato é da empresa; cada pedido só confirma que leu os termos.
    acknowledgeTerms: z.literal(true).optional(),
    // Campos legados mantidos para não quebrar clientes antigos. Não
    // substituem a confirmação por pedido nem a assinatura organizacional.
    acceptTerms: z.literal(true).optional(),
    termsVersion: termsVersionSchema.optional(),
  })
  .refine(exactlyOneTarget, {
    message: "Indique exatamente uma oferta ou uma necessidade.",
  });

export const introRouter = router({
  terms: organizationProcedure.query(() => ({
    version: CURRENT_TERMS_VERSION,
  })),

  request: organizationProcedure
    .input(requestInput)
    .mutation(({ ctx, input }) =>
      requestIntroduction({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        userId: ctx.session.user.id,
        role: ctx.membership.role,
        input,
      }),
    ),

  requestContext: organizationProcedure
    .input(targetListingInput)
    .query(async ({ ctx, input }) => {
      await requireActiveContract(ctx.db, ctx.activeOrganizationId);

      return getIntroductionRequestContext({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        input,
      });
    }),

  list: organizationProcedure
    .input(
      z
        .object({
          direction: z.enum(["inbox", "outbox", "all"]).default("all"),
          status: introductionStatusSchema.optional(),
        })
        .optional(),
    )
    .query(({ ctx, input }) =>
      listIntroductions({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        direction: input?.direction ?? "all",
        status: input?.status,
      }),
    ),

  accept: organizationProcedure
    .input(
      z.object({
        id: idSchema,
        // Campos legados aceites mas ignorados: já não há assinatura por
        // pedido, apenas a assinatura organizacional.
        acceptTerms: z.literal(true).optional(),
        termsVersion: termsVersionSchema.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      acceptIntroduction({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        userId: ctx.session.user.id,
        role: ctx.membership.role,
        introductionId: input.id,
      }),
    ),

  decline: organizationProcedure
    .input(z.object({ id: idSchema }))
    .mutation(({ ctx, input }) =>
      declineIntroduction({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        userId: ctx.session.user.id,
        role: ctx.membership.role,
        introductionId: input.id,
      }),
    ),

  cancel: organizationProcedure
    .input(z.object({ id: idSchema }))
    .mutation(({ ctx, input }) =>
      cancelIntroduction({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        userId: ctx.session.user.id,
        role: ctx.membership.role,
        introductionId: input.id,
      }),
    ),

  get: organizationProcedure
    .input(z.object({ id: idSchema }))
    .query(({ ctx, input }) =>
      getIntroduction({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        introductionId: input.id,
      }),
    ),
});
