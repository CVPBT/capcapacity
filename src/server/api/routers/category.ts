import { z } from "zod";
import { publicProcedure, router } from "@/server/api/trpc";
import {
  getCategoryAttributes,
  listCategories,
} from "@/server/modules/categories/service";

export const categoryRouter = router({
  list: publicProcedure.query(({ ctx }) => listCategories(ctx.db)),

  attributes: publicProcedure
    .input(z.object({ categoryId: z.string().min(1) }))
    .query(({ ctx, input }) => getCategoryAttributes(ctx.db, input.categoryId)),
});
