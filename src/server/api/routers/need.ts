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
  archiveNeed,
  createNeed,
  deleteArchivedNeed,
  getNeedById,
  getNeedForOrganization,
  getPublicNeedById,
  listMineNeeds,
  listPublicNeeds,
  updateNeed,
} from "@/server/modules/needs/service";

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
  needId: z.string().min(1),
});

export const needRouter = router({
  create: organizationProcedure
    .input(createInput)
    .mutation(async ({ ctx, input }) => {
      assertRole(ctx.membership.role, ["owner", "admin", "member"]);
      await requireActiveContract(ctx.db, ctx.activeOrganizationId);

      return createNeed({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        role: ctx.membership.role,
        input,
      });
    }),

  update: organizationProcedure
    .input(updateInput)
    .mutation(({ ctx, input }) => {
      const { needId, ...data } = input;

      return updateNeed({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        role: ctx.membership.role,
        needId,
        input: data,
      });
    }),

  archive: organizationProcedure
    .input(z.object({ needId: z.string().min(1) }))
    .mutation(({ ctx, input }) =>
      archiveNeed({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        role: ctx.membership.role,
        needId: input.needId,
      }),
    ),

  delete: organizationProcedure
    .input(z.object({ needId: z.string().min(1) }))
    .mutation(({ ctx, input }) =>
      deleteArchivedNeed({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        role: ctx.membership.role,
        needId: input.needId,
      }),
    ),

  listMine: organizationProcedure.query(({ ctx }) =>
    listMineNeeds({ db: ctx.db, organizationId: ctx.activeOrganizationId }),
  ),

  byIdMine: organizationProcedure
    .input(z.object({ needId: z.string().min(1) }))
    .query(({ ctx, input }) =>
      getNeedForOrganization({
        db: ctx.db,
        organizationId: ctx.activeOrganizationId,
        needId: input.needId,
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
      listPublicNeeds({
        db: ctx.db,
        ...input,
        viewerOrganizationId: ctx.activeOrganizationId,
      }),
    ),

  publicById: protectedProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(({ ctx, input }) =>
      getPublicNeedById({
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

      return getNeedById({
        db: ctx.db,
        id: input.id,
        viewerOrganizationId: ctx.activeOrganizationId,
      });
    }),
});
