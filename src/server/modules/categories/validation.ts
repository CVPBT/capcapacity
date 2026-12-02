import { z } from "zod";

// Validação e normalização do catálogo editável em `/admin/categories`.
// A validação autoritativa é sempre no servidor; o cliente só antecipa erros.

export const attributeDataTypes = [
  "STRING",
  "NUMBER",
  "INTEGER",
  "BOOLEAN",
  "ARRAY",
  "OBJECT",
  "DATE",
] as const;

export type AttributeDataType = (typeof attributeDataTypes)[number];

export function normalizeCategorySlug(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

// Converte "Tipo de produção", "tipo_de_producao" ou "TipoDeProdução" em
// `tipoDeProducao`, preservando camelCase já existente.
export function normalizeAttributeKey(value: string): string {
  const cleaned = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim();

  if (!cleaned) return "";

  const [first, ...rest] = cleaned.split(/\s+/);
  const head = `${first.charAt(0).toLowerCase()}${first.slice(1)}`;
  const tail = rest
    .map((part) => {
      const lower = part.toLowerCase();
      return `${lower.charAt(0).toUpperCase()}${lower.slice(1)}`;
    })
    .join("");

  return `${head}${tail}`.slice(0, 60);
}

const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .transform(normalizeCategorySlug)
  .refine(
    (value) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),
    "CATEGORY_SLUG_INVALID",
  );

const keySchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .transform(normalizeAttributeKey)
  .refine(
    (value) => /^[a-z][a-zA-Z0-9]*$/.test(value),
    "ATTRIBUTE_KEY_INVALID",
  );

export const categoryInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: slugSchema,
  description: z
    .string()
    .trim()
    .max(1000)
    .nullish()
    .transform((value) => (value && value.length > 0 ? value : null)),
});

export const categoryUpdateSchema = categoryInputSchema.extend({
  categoryId: z.string().min(1),
});

const validationRulesObject = z
  .object({
    min: z.number().optional(),
    max: z.number().optional(),
    minLength: z.number().int().min(0).optional(),
    maxLength: z.number().int().min(0).optional(),
    options: z
      .array(z.union([z.string(), z.number(), z.boolean()]))
      .min(1)
      .max(100)
      .optional(),
  })
  .strict()
  .superRefine((rules, ctx) => {
    if (
      rules.min !== undefined &&
      rules.max !== undefined &&
      rules.min > rules.max
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["max"],
        message: "VALIDATION_RULES_MIN_GREATER_THAN_MAX",
      });
    }

    if (
      rules.minLength !== undefined &&
      rules.maxLength !== undefined &&
      rules.minLength > rules.maxLength
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxLength"],
        message: "VALIDATION_RULES_LENGTH_ORDER",
      });
    }
  });

const validationRulesSchema = validationRulesObject
  .nullish()
  .transform((value) =>
    value && Object.keys(value).length > 0 ? value : null,
  );

function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value && value.length > 0 ? value : null));
}

const showWhenValueSchema = z.union([z.string(), z.number(), z.boolean()]);

// Condição de visibilidade: `{ key, equals }`, onde `equals` é um valor ou uma
// lista de valores. A existência de `key` na categoria é validada no serviço,
// que tem acesso às definições irmãs.
export const showWhenSchema = z
  .object({
    key: z.string().trim().min(1).max(80),
    equals: z.union([
      showWhenValueSchema,
      z.array(showWhenValueSchema).min(1).max(50),
    ]),
  })
  .strict();

const attributeBaseSchema = z.object({
  name: z.string().trim().min(2).max(120),
  key: keySchema,
  dataType: z.enum(attributeDataTypes),
  unit: optionalText(40),
  isRequired: z.boolean().default(false),
  isFilterable: z.boolean().default(false),
  validationRules: validationRulesSchema,
  group: optionalText(60),
  helpText: optionalText(300),
  placeholder: optionalText(160),
  sortOrder: z.number().int().min(-10_000).max(10_000).default(0),
  showWhen: showWhenSchema
    .nullish()
    .transform((value) => (value ? value : null)),
  offerLabel: optionalText(120),
  needLabel: optionalText(120),
});

function refineAttributeDefinition(
  value: {
    dataType: AttributeDataType;
    validationRules: {
      min?: number;
      max?: number;
      minLength?: number;
      maxLength?: number;
      options?: unknown[];
    } | null;
  },
  ctx: z.RefinementCtx,
) {
  const rules = value.validationRules;

  if (!rules) return;

  if (
    rules.options &&
    value.dataType !== "STRING" &&
    value.dataType !== "ARRAY"
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["validationRules", "options"],
      message: "VALIDATION_RULES_OPTIONS_TYPE",
    });
  }

  if (
    (rules.min !== undefined || rules.max !== undefined) &&
    value.dataType !== "NUMBER" &&
    value.dataType !== "INTEGER"
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["validationRules", "min"],
      message: "VALIDATION_RULES_RANGE_TYPE",
    });
  }

  if (
    (rules.minLength !== undefined || rules.maxLength !== undefined) &&
    value.dataType !== "STRING"
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["validationRules", "minLength"],
      message: "VALIDATION_RULES_LENGTH_TYPE",
    });
  }
}

export const attributeDefinitionInputSchema = attributeBaseSchema.superRefine(
  refineAttributeDefinition,
);

export const createAttributeDefinitionInputSchema = attributeBaseSchema
  .extend({ categoryId: z.string().min(1) })
  .superRefine(refineAttributeDefinition);

export const updateAttributeDefinitionInputSchema = attributeBaseSchema
  .extend({
    categoryId: z.string().min(1),
    attributeId: z.string().min(1),
  })
  .superRefine(refineAttributeDefinition);

export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;
export type AttributeDefinitionInput = z.infer<
  typeof attributeDefinitionInputSchema
>;
export type CreateAttributeDefinitionInput = z.infer<
  typeof createAttributeDefinitionInputSchema
>;
export type UpdateAttributeDefinitionInput = z.infer<
  typeof updateAttributeDefinitionInputSchema
>;
