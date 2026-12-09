import { TRPCError } from "@trpc/server";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { Prisma as PrismaNamespace } from "@/generated/prisma/client";
import {
  type CreateAttributeDefinitionInput,
  categoryInputSchema,
  categoryUpdateSchema,
  createAttributeDefinitionInputSchema,
  type UpdateAttributeDefinitionInput,
  updateAttributeDefinitionInputSchema,
} from "./validation";

type Db = PrismaClient;

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof PrismaNamespace.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function isForeignKeyError(error: unknown): boolean {
  return (
    error instanceof PrismaNamespace.PrismaClientKnownRequestError &&
    error.code === "P2003"
  );
}

function jsonForDatabase(
  value: unknown,
): Prisma.InputJsonValue | typeof PrismaNamespace.DbNull {
  return value === null
    ? PrismaNamespace.DbNull
    : (value as Prisma.InputJsonValue);
}

function assertShowWhenKeyExists(
  definitions: { key: string }[],
  showWhen: { key: string } | null,
) {
  if (!showWhen) {
    return;
  }

  if (!definitions.some((definition) => definition.key === showWhen.key)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "ATTRIBUTE_SHOWWHEN_KEY_NOT_FOUND",
    });
  }
}

function asJsonObject(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function showWhenKey(showWhen: unknown): string | null {
  const condition = asJsonObject(showWhen);
  return typeof condition?.key === "string" ? condition.key : null;
}

// Considera que a chave tem valor guardado apenas quando existe e contém um
// valor útil. `null`, `undefined`, string vazia, array vazio e objeto vazio são
// tratados como ausência de dados para não bloquear a manutenção do catálogo
// por resíduos/limpeza de formulários.
function hasStoredAttributeValue(attributes: unknown, key: string): boolean {
  const record = asJsonObject(attributes);

  if (!record || !Object.hasOwn(record, key)) {
    return false;
  }

  const value = record[key];

  if (value === null || value === undefined) {
    return false;
  }

  if (typeof value === "string" && value.length === 0) {
    return false;
  }

  if (Array.isArray(value) && value.length === 0) {
    return false;
  }

  if (asJsonObject(value) && Object.keys(value).length === 0) {
    return false;
  }

  return true;
}

async function categoryHasAttributeValue(
  db: Db,
  categoryId: string,
  key: string,
): Promise<boolean> {
  const [offers, needs] = await Promise.all([
    db.offer.findMany({
      where: { categoryId },
      select: { attributes: true },
    }),
    db.need.findMany({
      where: { categoryId },
      select: { attributes: true },
    }),
  ]);

  return [...offers, ...needs].some(({ attributes }) =>
    hasStoredAttributeValue(attributes, key),
  );
}

export function listCategories(db: PrismaClient) {
  return db.category.findMany({
    include: { attributeDefinitions: { orderBy: { name: "asc" } } },
    orderBy: { name: "asc" },
  });
}

export function listCategoriesForAdmin(db: PrismaClient) {
  return db.category.findMany({
    include: {
      attributeDefinitions: { orderBy: { name: "asc" } },
      _count: { select: { offers: true, needs: true } },
    },
    orderBy: { name: "asc" },
  });
}

export function getCategoryAttributes(db: PrismaClient, categoryId: string) {
  return db.category.findUnique({
    where: { id: categoryId },
    include: { attributeDefinitions: { orderBy: { name: "asc" } } },
  });
}

export async function createCategory(db: Db, rawInput: unknown) {
  const input = categoryInputSchema.parse(rawInput);

  const existing = await db.category.findUnique({
    where: { slug: input.slug },
    select: { id: true },
  });

  if (existing) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "CATEGORY_SLUG_EXISTS",
    });
  }

  try {
    return await db.category.create({
      data: {
        name: input.name,
        slug: input.slug,
        description: input.description,
      },
      include: { attributeDefinitions: true },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "CATEGORY_SLUG_EXISTS",
      });
    }

    throw error;
  }
}

export async function updateCategory(db: Db, rawInput: unknown) {
  const { categoryId, ...input } = categoryUpdateSchema.parse(rawInput);

  const current = await db.category.findUnique({
    where: { id: categoryId },
    select: { id: true },
  });

  if (!current) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "CATEGORY_NOT_FOUND",
    });
  }

  const duplicate = await db.category.findFirst({
    where: { slug: input.slug, id: { not: categoryId } },
    select: { id: true },
  });

  if (duplicate) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "CATEGORY_SLUG_EXISTS",
    });
  }

  try {
    return await db.category.update({
      where: { id: categoryId },
      data: {
        name: input.name,
        slug: input.slug,
        description: input.description,
      },
      include: { attributeDefinitions: true },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "CATEGORY_SLUG_EXISTS",
      });
    }

    throw error;
  }
}

export async function deleteCategory(db: Db, categoryId: string) {
  const category = await db.category.findUnique({
    where: { id: categoryId },
    select: {
      id: true,
      _count: { select: { offers: true, needs: true } },
    },
  });

  if (!category) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "CATEGORY_NOT_FOUND",
    });
  }

  if (category._count.offers > 0 || category._count.needs > 0) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "CATEGORY_HAS_LISTINGS",
    });
  }

  try {
    await db.category.delete({ where: { id: categoryId } });
    return { id: categoryId };
  } catch (error) {
    if (isForeignKeyError(error)) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "CATEGORY_HAS_LISTINGS",
      });
    }

    throw error;
  }
}

export async function createAttributeDefinition(
  db: Db,
  rawInput: CreateAttributeDefinitionInput,
) {
  const input = createAttributeDefinitionInputSchema.parse(rawInput);

  const category = await db.category.findUnique({
    where: { id: input.categoryId },
    select: {
      id: true,
      attributeDefinitions: { select: { key: true } },
    },
  });

  if (!category) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "CATEGORY_NOT_FOUND",
    });
  }

  assertShowWhenKeyExists(category.attributeDefinitions, input.showWhen);

  const existing = await db.attributeDefinition.findUnique({
    where: {
      categoryId_key: { categoryId: input.categoryId, key: input.key },
    },
    select: { id: true },
  });

  if (existing) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "ATTRIBUTE_KEY_EXISTS",
    });
  }

  try {
    return await db.attributeDefinition.create({
      data: {
        categoryId: input.categoryId,
        name: input.name,
        key: input.key,
        dataType: input.dataType,
        unit: input.unit,
        isRequired: input.isRequired,
        isFilterable: input.isFilterable,
        validationRules: jsonForDatabase(input.validationRules),
        group: input.group,
        helpText: input.helpText,
        placeholder: input.placeholder,
        sortOrder: input.sortOrder,
        showWhen: jsonForDatabase(input.showWhen),
        offerLabel: input.offerLabel,
        needLabel: input.needLabel,
      },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "ATTRIBUTE_KEY_EXISTS",
      });
    }

    throw error;
  }
}

export async function updateAttributeDefinition(
  db: Db,
  rawInput: UpdateAttributeDefinitionInput,
) {
  const input = updateAttributeDefinitionInputSchema.parse(rawInput);

  const current = await db.attributeDefinition.findFirst({
    where: { id: input.attributeId, categoryId: input.categoryId },
    select: { id: true, key: true },
  });

  if (!current) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "ATTRIBUTE_NOT_FOUND",
    });
  }

  const duplicate = await db.attributeDefinition.findFirst({
    where: {
      categoryId: input.categoryId,
      key: input.key,
      id: { not: input.attributeId },
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "ATTRIBUTE_KEY_EXISTS",
    });
  }

  const siblings = await db.attributeDefinition.findMany({
    where: { categoryId: input.categoryId, id: { not: input.attributeId } },
    select: { id: true, key: true, showWhen: true },
  });

  assertShowWhenKeyExists(siblings, input.showWhen);

  const keyChanged = input.key !== current.key;

  if (
    keyChanged &&
    (await categoryHasAttributeValue(db, input.categoryId, current.key))
  ) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "ATTRIBUTE_KEY_IN_USE",
    });
  }

  const data: Prisma.AttributeDefinitionUpdateInput = {
    name: input.name,
    key: input.key,
    dataType: input.dataType,
    unit: input.unit,
    isRequired: input.isRequired,
    isFilterable: input.isFilterable,
    validationRules: jsonForDatabase(input.validationRules),
    group: input.group,
    helpText: input.helpText,
    placeholder: input.placeholder,
    sortOrder: input.sortOrder,
    showWhen: jsonForDatabase(input.showWhen),
    offerLabel: input.offerLabel,
    needLabel: input.needLabel,
  };

  try {
    if (!keyChanged) {
      return await db.attributeDefinition.update({
        where: { id: input.attributeId },
        data,
      });
    }

    const dependents = siblings.filter(
      (sibling) => showWhenKey(sibling.showWhen) === current.key,
    );

    return await db.$transaction(async (tx) => {
      const updated = await tx.attributeDefinition.update({
        where: { id: input.attributeId },
        data,
      });

      for (const dependent of dependents) {
        const condition = asJsonObject(dependent.showWhen);

        if (!condition) {
          continue;
        }

        await tx.attributeDefinition.update({
          where: { id: dependent.id },
          data: {
            showWhen: {
              ...condition,
              key: input.key,
            } as Prisma.InputJsonValue,
          },
        });
      }

      return updated;
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "ATTRIBUTE_KEY_EXISTS",
      });
    }

    throw error;
  }
}

export async function deleteAttributeDefinition(
  db: Db,
  args: { categoryId: string; attributeId: string },
) {
  const current = await db.attributeDefinition.findFirst({
    where: { id: args.attributeId, categoryId: args.categoryId },
    select: { id: true, key: true },
  });

  if (!current) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "ATTRIBUTE_NOT_FOUND",
    });
  }

  const siblings = await db.attributeDefinition.findMany({
    where: { categoryId: args.categoryId, id: { not: args.attributeId } },
    select: { showWhen: true },
  });

  if (
    siblings.some((sibling) => showWhenKey(sibling.showWhen) === current.key)
  ) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "ATTRIBUTE_REFERENCED_BY_VISIBILITY",
    });
  }

  if (await categoryHasAttributeValue(db, args.categoryId, current.key)) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "ATTRIBUTE_HAS_DATA",
    });
  }

  await db.attributeDefinition.delete({ where: { id: args.attributeId } });

  return { id: args.attributeId };
}
