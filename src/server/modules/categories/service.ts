import type { PrismaClient } from "@/generated/prisma/client";

export function listCategories(db: PrismaClient) {
  return db.category.findMany({
    include: { attributeDefinitions: { orderBy: { name: "asc" } } },
    orderBy: { name: "asc" },
  });
}

export function getCategoryAttributes(db: PrismaClient, categoryId: string) {
  return db.category.findUnique({
    where: { id: categoryId },
    include: { attributeDefinitions: { orderBy: { name: "asc" } } },
  });
}
