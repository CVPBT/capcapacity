import { z } from "zod";
import { platformAdminProcedure, router } from "@/server/api/trpc";
import {
  getAdminOverview,
  listModerationListings,
} from "@/server/modules/admin/service";
import {
  getDealForAdmin,
  listDealsForAdmin,
  markDealPayment,
} from "@/server/modules/deals/deal";
import {
  archiveListing,
  listModerationHistory,
} from "@/server/modules/moderation/service";
import { adminCategoryRouter } from "./admin-category";

const entityKindSchema = z.enum(["OFFER", "NEED"]);
const listingStatusSchema = z.enum(["DRAFT", "ACTIVE", "PAUSED", "ARCHIVED"]);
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
const dealIdSchema = z.string().min(1);

const moderationRouter = router({
  list: platformAdminProcedure
    .input(
      z.object({
        kind: entityKindSchema,
        status: listingStatusSchema.optional(),
        query: z.string().trim().max(100).optional(),
        limit: z.number().int().min(1).max(100).default(30),
      }),
    )
    .query(({ ctx, input }) =>
      listModerationListings({
        db: ctx.db,
        kind: input.kind,
        status: input.status,
        query: input.query,
        limit: input.limit,
      }),
    ),

  archive: platformAdminProcedure
    .input(
      z.object({
        kind: entityKindSchema,
        entityId: z.string().min(1),
        reason: z.string().trim().min(3).max(1000),
      }),
    )
    .mutation(({ ctx, input }) =>
      archiveListing({
        db: ctx.db,
        adminUserId: ctx.session.user.id,
        adminEmail: ctx.session.user.email,
        kind: input.kind,
        entityId: input.entityId,
        reason: input.reason,
      }),
    ),

  history: platformAdminProcedure
    .input(
      z.object({
        kind: entityKindSchema.optional(),
        entityId: z.string().min(1).optional(),
        limit: z.number().int().min(1).max(100).default(20),
      }),
    )
    .query(({ ctx, input }) =>
      listModerationHistory({
        db: ctx.db,
        entityKind: input.kind,
        entityId: input.entityId,
        limit: input.limit,
      }),
    ),
});

const dealsAdminRouter = router({
  list: platformAdminProcedure
    .input(
      z
        .object({
          status: dealStatusSchema.optional(),
          query: z.string().trim().max(200).optional(),
          limit: z.number().int().min(1).max(100).default(50),
        })
        .optional(),
    )
    .query(({ ctx, input }) =>
      listDealsForAdmin({
        db: ctx.db,
        status: input?.status,
        query: input?.query,
        limit: input?.limit,
      }),
    ),

  get: platformAdminProcedure
    .input(z.object({ id: dealIdSchema }))
    .query(({ ctx, input }) =>
      getDealForAdmin({ db: ctx.db, dealId: input.id }),
    ),

  markPayment: platformAdminProcedure
    .input(
      z.object({
        dealId: dealIdSchema,
        milestoneId: dealIdSchema,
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

export const adminRouter = router({
  overview: platformAdminProcedure.query(({ ctx }) => getAdminOverview(ctx.db)),
  categories: adminCategoryRouter,
  moderation: moderationRouter,
  deals: dealsAdminRouter,
});
