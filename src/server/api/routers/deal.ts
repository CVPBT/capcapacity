import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  organizationProcedure,
  platformAdminProcedure,
  router,
} from "@/server/api/trpc";
import {
  acceptDealTerms,
  createDeal,
  getDeal,
  listDeals,
  markDealPayment,
  updateMilestone,
} from "@/server/modules/deals/deal";

const idSchema = z.string().min(1);
const termsVersionSchema = z.string().trim().min(1).max(50);

const moneySchema = z.union([
  z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Valor inválido."),
  z.number().positive().finite(),
]);

const dealStatusSchema = z.enum([
  "DRAFT",
  "TERMS_ACCEPTED",
  "IN_PROGRESS",
  "DELIVERED",
  "ACCEPTED",
  "COMPLETED",
  "CANCELLED",
  "DISPUTED",
]);

const milestoneInput = z.object({
  title: z.string().trim().min(1).max(200),
  amount: moneySchema,
  dueDate: z.coerce.date().optional(),
  acceptanceCriteria: z.string().trim().min(1).max(2000).optional(),
});

const milestoneActionSchema = z.enum(["submit", "accept", "dispute"]);
const milestoneStatusActionSchema = z.enum([
  "SUBMITTED",
  "ACCEPTED",
  "DISPUTED",
]);

const statusToAction: Record<
  z.infer<typeof milestoneStatusActionSchema>,
  z.infer<typeof milestoneActionSchema>
> = {
  SUBMITTED: "submit",
  ACCEPTED: "accept",
  DISPUTED: "dispute",
};

export const dealRouter = router({
  create: organizationProcedure
    .input(
      z
        .object({
          introductionId: idSchema.optional(),
          introId: idSchema.optional(),
          title: z.string().trim().min(3).max(200),
          scope: z.string().trim().max(5000).optional(),
          amount: moneySchema,
          currency: z.string().trim().length(3).default("EUR"),
          acceptTerms: z.literal(true),
          termsVersion: termsVersionSchema,
          milestones: z.array(milestoneInput).max(50).optional(),
        })
        .refine(
          (value) =>
            Number(Boolean(value.introductionId)) +
              Number(Boolean(value.introId)) ===
            1,
          { message: "Indica introductionId (ou introId)." },
        ),
    )
    .mutation(({ ctx, input }) => {
      const introductionId = input.introductionId ?? input.introId;

      if (!introductionId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Indica a introdução.",
        });
      }

      return createDeal({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        userId: ctx.session.user.id,
        role: ctx.membership.role,
        input: {
          introductionId,
          title: input.title,
          scope: input.scope,
          amount: input.amount,
          currency: input.currency,
          acceptTerms: input.acceptTerms,
          termsVersion: input.termsVersion,
          milestones: input.milestones,
        },
      });
    }),

  acceptTerms: organizationProcedure
    .input(
      z.object({
        dealId: idSchema,
        acceptTerms: z.literal(true),
        termsVersion: termsVersionSchema,
      }),
    )
    .mutation(({ ctx, input }) =>
      acceptDealTerms({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        userId: ctx.session.user.id,
        role: ctx.membership.role,
        input,
      }),
    ),

  get: organizationProcedure
    .input(z.object({ id: idSchema }))
    .query(({ ctx, input }) =>
      getDeal({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        dealId: input.id,
      }),
    ),

  list: organizationProcedure
    .input(
      z
        .object({
          role: z.enum(["all", "buyer", "supplier"]).default("all"),
          status: dealStatusSchema.optional(),
        })
        .optional(),
    )
    .query(({ ctx, input }) =>
      listDeals({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        role: input?.role ?? "all",
        status: input?.status,
      }),
    ),

  updateMilestone: organizationProcedure
    .input(
      z
        .object({
          dealId: idSchema,
          milestoneId: idSchema,
          action: milestoneActionSchema.optional(),
          status: milestoneStatusActionSchema.optional(),
        })
        .refine(
          (value) =>
            Number(Boolean(value.action)) + Number(Boolean(value.status)) === 1,
          {
            message:
              "Indica action (submit/accept/dispute) ou status (SUBMITTED/ACCEPTED/DISPUTED).",
          },
        ),
    )
    .mutation(({ ctx, input }) => {
      const action =
        input.action ??
        (input.status ? statusToAction[input.status] : undefined);

      if (!action) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Ação de milestone inválida.",
        });
      }

      return updateMilestone({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        userId: ctx.session.user.id,
        role: ctx.membership.role,
        input: {
          dealId: input.dealId,
          milestoneId: input.milestoneId,
          action,
        },
      });
    }),

  // Operação de plataforma: receber/libertar pagamentos manuais. Nunca é
  // exposta às organizações. A via canónica é `admin.deals.markPayment`;
  // mantém-se o alias para compatibilidade.
  markPayment: platformAdminProcedure
    .input(
      z.object({
        dealId: idSchema,
        milestoneId: idSchema,
        action: z.enum(["received", "released"]),
      }),
    )
    .mutation(({ ctx, input }) =>
      markDealPayment({
        db: ctx.db,
        adminUserId: ctx.session.user.id,
        input,
      }),
    ),
});
