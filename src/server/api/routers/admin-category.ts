import { z } from "zod";
import { platformAdminProcedure, router } from "@/server/api/trpc";
import {
  createAttributeDefinition,
  createCategory,
  deleteAttributeDefinition,
  deleteCategory,
  listCategoriesForAdmin,
  updateAttributeDefinition,
  updateCategory,
} from "@/server/modules/categories/service";
import {
  categoryInputSchema,
  categoryUpdateSchema,
  createAttributeDefinitionInputSchema,
  updateAttributeDefinitionInputSchema,
} from "@/server/modules/categories/validation";

// Auditoria mínima do catálogo: log do servidor com identificadores, sem PII
// direta (email/nome). A auditoria de moderação vive em `moderation_actions`.
function logCatalogAction(args: {
  adminUserId: string;
  action: string;
  entityId: string;
}) {
  console.info("[admin] catalog action", args);
}

export const adminCategoryRouter = router({
  list: platformAdminProcedure.query(({ ctx }) =>
    listCategoriesForAdmin(ctx.db),
  ),

  create: platformAdminProcedure
    .input(categoryInputSchema)
    .mutation(async ({ ctx, input }) => {
      const category = await createCategory(ctx.db, input);
      logCatalogAction({
        adminUserId: ctx.session.user.id,
        action: "category.create",
        entityId: category.id,
      });
      return category;
    }),

  update: platformAdminProcedure
    .input(categoryUpdateSchema)
    .mutation(async ({ ctx, input }) => {
      const category = await updateCategory(ctx.db, input);
      logCatalogAction({
        adminUserId: ctx.session.user.id,
        action: "category.update",
        entityId: category.id,
      });
      return category;
    }),

  remove: platformAdminProcedure
    .input(z.object({ categoryId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const removed = await deleteCategory(ctx.db, input.categoryId);
      logCatalogAction({
        adminUserId: ctx.session.user.id,
        action: "category.delete",
        entityId: removed.id,
      });
      return removed;
    }),

  createAttribute: platformAdminProcedure
    .input(createAttributeDefinitionInputSchema)
    .mutation(async ({ ctx, input }) => {
      const attribute = await createAttributeDefinition(ctx.db, input);
      logCatalogAction({
        adminUserId: ctx.session.user.id,
        action: "attribute.create",
        entityId: attribute.id,
      });
      return attribute;
    }),

  updateAttribute: platformAdminProcedure
    .input(updateAttributeDefinitionInputSchema)
    .mutation(async ({ ctx, input }) => {
      const attribute = await updateAttributeDefinition(ctx.db, input);
      logCatalogAction({
        adminUserId: ctx.session.user.id,
        action: "attribute.update",
        entityId: attribute.id,
      });
      return attribute;
    }),

  removeAttribute: platformAdminProcedure
    .input(
      z.object({
        categoryId: z.string().min(1),
        attributeId: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const removed = await deleteAttributeDefinition(ctx.db, input);
      logCatalogAction({
        adminUserId: ctx.session.user.id,
        action: "attribute.delete",
        entityId: removed.id,
      });
      return removed;
    }),
});
