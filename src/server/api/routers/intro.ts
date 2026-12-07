import { z } from "zod";
import { organizationProcedure, router } from "@/server/api/trpc";
import {
  acceptIntroduction,
  declineIntroduction,
  getIntroduction,
  listIntroductions,
  requestIntroduction,
} from "@/server/modules/deals/intro";

const idSchema = z.string().min(1);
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
  })
  .refine(
    (value) =>
      Number(Boolean(value.offerId)) + Number(Boolean(value.needId)) === 1,
    { message: "Indica exatamente uma oferta ou uma necessidade." },
  );

export const introRouter = router({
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
    .input(z.object({ id: idSchema }))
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
