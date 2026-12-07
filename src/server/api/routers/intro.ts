import { z } from "zod";
import { organizationProcedure, router } from "@/server/api/trpc";
import {
  acceptIntroduction,
  declineIntroduction,
  getIntroduction,
  listIntroductions,
  requestIntroduction,
} from "@/server/modules/deals/intro";
import { MANAGED_DEALS_TERMS_VERSION } from "@/server/modules/deals/terms";

const idSchema = z.string().min(1);
const termsVersionSchema = z.string().trim().min(1).max(50);
const introductionStatusSchema = z.enum([
  "REQUESTED",
  "ACCEPTED",
  "DECLINED",
  "EXPIRED",
]);

const requestInput = z
  .object({
    offerId: idSchema.optional(),
    needId: idSchema.optional(),
    message: z.string().trim().min(1).max(1000).optional(),
    acceptTerms: z.literal(true),
    termsVersion: termsVersionSchema,
  })
  .refine(
    (value) =>
      Number(Boolean(value.offerId)) + Number(Boolean(value.needId)) === 1,
    { message: "Indica exatamente uma oferta ou uma necessidade." },
  );

export const introRouter = router({
  terms: organizationProcedure.query(() => ({
    version: MANAGED_DEALS_TERMS_VERSION,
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
        acceptTerms: z.literal(true),
        termsVersion: termsVersionSchema,
      }),
    )
    .mutation(({ ctx, input }) =>
      acceptIntroduction({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        userId: ctx.session.user.id,
        role: ctx.membership.role,
        introductionId: input.id,
        acceptTerms: input.acceptTerms,
        termsVersion: input.termsVersion,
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
