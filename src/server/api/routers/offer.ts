import { z } from "zod";
import { AVAILABILITY_TYPES } from "@/lib/availability";
import {
  assertRole,
  organizationProcedure,
  protectedProcedure,
  router,
} from "@/server/api/trpc";
import { requireActiveContract } from "@/server/modules/contracts/service";
import {
  archiveOffer,
  createOffer,
  deleteArchivedOffer,
  getOfferById,
  getOfferForOrganization,
  getPublicOfferById,
  listMineOffers,
  listPublicOffers,
  updateOffer,
} from "@/server/modules/offers/service";

const attributesSchema = z.record(z.string(), z.unknown());
const statusSchema = z.enum(["DRAFT", "ACTIVE", "PAUSED"]);

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const createInput = z.object({
  categoryId: z.string().min(1),
  title: z.string().min(3).max(120),
  description: z.string().max(5000).optional(),
  attributes: attributesSchema.default({}),
  status: statusSchema.default("DRAFT"),
  availabilityType: z.enum(AVAILABILITY_TYPES).nullable().optional(),
  availableFrom: dateOnly.nullable().optional(),
  availableUntil: dateOnly.nullable().optional(),
  leadTimeDays: z.number().int().min(0).max(3650).nullable().optional(),
  availabilityNote: z.string().max(500).nullable().optional(),
});

const updateInput = createInput.partial().extend({
  offerId: z.string().min(1),
});

export const offerRouter = router({
  create: organizationProcedure
    .input(createInput)
    .mutation(async ({ ctx, input }) => {
      // O papel é verificado primeiro para não consultar a base de dados por
      // um pedido que já sabemos estar proibido.
      assertRole(ctx.membership.role, ["owner", "admin", "member"]);
      await requireActiveContract(ctx.db, ctx.activeOrganizationId);

      return createOffer({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        role: ctx.membership.role,
        input,
      });
    }),

  update: organizationProcedure
    .input(updateInput)
    .mutation(({ ctx, input }) => {
      const { offerId, ...data } = input;

      return updateOffer({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        role: ctx.membership.role,
        offerId,
        input: data,
      });
    }),

  archive: organizationProcedure
    .input(z.object({ offerId: z.string().min(1) }))
    .mutation(({ ctx, input }) =>
      archiveOffer({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        role: ctx.membership.role,
        offerId: input.offerId,
      }),
    ),

  delete: organizationProcedure
    .input(z.object({ offerId: z.string().min(1) }))
    .mutation(({ ctx, input }) =>
      deleteArchivedOffer({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        role: ctx.membership.role,
        offerId: input.offerId,
      }),
    ),

  listMine: organizationProcedure.query(({ ctx }) =>
    listMineOffers({ db: ctx.db, organizationId: ctx.activeOrganizationId }),
  ),

  byIdMine: organizationProcedure
    .input(z.object({ offerId: z.string().min(1) }))
    .query(({ ctx, input }) =>
      getOfferForOrganization({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        offerId: input.offerId,
      }),
    ),

  listPublic: protectedProcedure
    .input(
      z.object({
        categoryId: z.string().optional(),
        cursor: z.string().optional(),
        limit: z.number().int().min(1).max(50).default(20),
      }),
    )
    .query(({ ctx, input }) =>
      listPublicOffers({
        db: ctx.db,
        ...input,
        viewerOrganizationId: ctx.activeOrganizationId,
      }),
    ),

  publicById: protectedProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(({ ctx, input }) =>
      getPublicOfferById({
        db: ctx.db,
        id: input.id,
        viewerOrganizationId: ctx.activeOrganizationId,
      }),
    ),

  // O detalhe completo exige contrato ativo: sem ele a resposta é apenas
  // FORBIDDEN/CONTRACT_REQUIRED, nunca uma versão parcial do registo.
  byId: organizationProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      await requireActiveContract(ctx.db, ctx.activeOrganizationId);

      return getOfferById({
        db: ctx.db,
        id: input.id,
        viewerOrganizationId: ctx.activeOrganizationId,
      });
    }),
});
