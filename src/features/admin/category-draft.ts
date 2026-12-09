import {
  normalizeAttributeKey,
  normalizeCategorySlug,
} from "@/lib/category-naming";

// Modelo de rascunho (cliente) e conversões para os payloads da API.
// Tudo aqui é puro e testável para manter o componente focado em UI.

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

export type AttributeOptionDraft = {
  id: string;
  value: string;
};

export type AttributeRules = {
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  options?: (string | number | boolean)[];
};

export type ShowWhenValue = string | number | boolean;

export type AttributeShowWhen = {
  key: string;
  equals: ShowWhenValue | ShowWhenValue[];
};

export type AttributeDraft = {
  localId: string;
  name: string;
  key: string;
  keyTouched: boolean;
  dataType: AttributeDataType;
  unit: string;
  group: string;
  sortOrder: string;
  isRequired: boolean;
  isFilterable: boolean;
  offerLabel: string;
  needLabel: string;
  helpText: string;
  placeholder: string;
  min: string;
  max: string;
  minLength: string;
  maxLength: string;
  options: AttributeOptionDraft[];
  showWhenEnabled: boolean;
  showWhenKey: string;
  showWhenValue: string;
  // Guarda a condição original para não perder listas de valores legadas
  // quando o utilizador edita apenas outros campos do atributo.
  originalShowWhen: AttributeShowWhen | null;
};

export type AttributeReference = {
  id?: string;
  name: string;
  key: string;
  dataType: AttributeDataType;
  options: string[];
};

export type AttributeDefinitionLike = {
  id: string;
  name: string;
  key: string;
  dataType: string;
  unit: string | null;
  isRequired: boolean;
  isFilterable: boolean;
  validationRules: unknown;
  group: string | null;
  helpText: string | null;
  placeholder: string | null;
  sortOrder: number;
  showWhen: unknown;
  offerLabel?: string | null;
  needLabel?: string | null;
};

export type CategoryPayload = {
  name: string;
  slug: string;
  description: string | null;
};

export type AttributePayload = {
  name: string;
  key: string;
  dataType: AttributeDataType;
  unit: string | null;
  isRequired: boolean;
  isFilterable: boolean;
  validationRules: AttributeRules | null;
  group: string | null;
  helpText: string | null;
  placeholder: string | null;
  sortOrder: number;
  showWhen: AttributeShowWhen | null;
  offerLabel: string | null;
  needLabel: string | null;
};

let localIdCounter = 0;

export function createLocalId(prefix = "id"): string {
  localIdCounter += 1;
  return `${prefix}-${localIdCounter}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isShowWhenPrimitive(value: unknown): value is ShowWhenValue {
  return (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  );
}

export function normalizeDataType(value: unknown): AttributeDataType {
  return typeof value === "string" &&
    (attributeDataTypes as readonly string[]).includes(value)
    ? (value as AttributeDataType)
    : "STRING";
}

// Leitura defensiva de JSON guardado: campos desconhecidos ou com tipos
// errados são ignorados em vez de rebentar o formulário.
export function readValidationRules(value: unknown): AttributeRules {
  const rules: AttributeRules = {};

  if (!isRecord(value)) return rules;

  for (const field of ["min", "max", "minLength", "maxLength"] as const) {
    const candidate = value[field];

    if (typeof candidate === "number" && Number.isFinite(candidate)) {
      rules[field] = candidate;
    }
  }

  if (Array.isArray(value.options)) {
    const options = value.options.filter(isShowWhenPrimitive);

    if (options.length > 0) {
      rules.options = options;
    }
  }

  return rules;
}

export function readShowWhen(value: unknown): AttributeShowWhen | null {
  if (!isRecord(value)) return null;

  const key = typeof value.key === "string" ? value.key.trim() : "";
  if (!key) return null;

  const equals = value.equals;

  if (isShowWhenPrimitive(equals)) {
    return { key, equals };
  }

  if (
    Array.isArray(equals) &&
    equals.length > 0 &&
    equals.every(isShowWhenPrimitive)
  ) {
    return { key, equals };
  }

  return null;
}

export function getAttributeOptions(value: unknown): string[] {
  return (readValidationRules(value).options ?? []).map((option) =>
    String(option),
  );
}

export function createAttributeDraft(options?: {
  id?: string;
  sortOrder?: number;
}): AttributeDraft {
  return {
    localId: options?.id ?? createLocalId("attribute"),
    name: "",
    key: "",
    keyTouched: false,
    dataType: "STRING",
    unit: "",
    group: "",
    sortOrder: String(options?.sortOrder ?? 0),
    isRequired: false,
    isFilterable: false,
    offerLabel: "",
    needLabel: "",
    helpText: "",
    placeholder: "",
    min: "",
    max: "",
    minLength: "",
    maxLength: "",
    options: [],
    showWhenEnabled: false,
    showWhenKey: "",
    showWhenValue: "",
    originalShowWhen: null,
  };
}

export function createOptionDraft(value = ""): AttributeOptionDraft {
  return { id: createLocalId("option"), value };
}

function firstShowWhenValue(value: AttributeShowWhen["equals"]): string {
  const first = Array.isArray(value) ? value[0] : value;

  if (typeof first === "boolean") return first ? "true" : "false";

  return String(first ?? "");
}

export function attributeDraftFromDefinition(
  attribute: AttributeDefinitionLike,
): AttributeDraft {
  const rules = readValidationRules(attribute.validationRules);
  const showWhen = readShowWhen(attribute.showWhen);

  return {
    localId: attribute.id,
    name: attribute.name,
    key: attribute.key,
    keyTouched: true,
    dataType: normalizeDataType(attribute.dataType),
    unit: attribute.unit ?? "",
    group: attribute.group ?? "",
    sortOrder: String(attribute.sortOrder),
    isRequired: attribute.isRequired,
    isFilterable: attribute.isFilterable,
    offerLabel: attribute.offerLabel ?? "",
    needLabel: attribute.needLabel ?? "",
    helpText: attribute.helpText ?? "",
    placeholder: attribute.placeholder ?? "",
    min: rules.min !== undefined ? String(rules.min) : "",
    max: rules.max !== undefined ? String(rules.max) : "",
    minLength: rules.minLength !== undefined ? String(rules.minLength) : "",
    maxLength: rules.maxLength !== undefined ? String(rules.maxLength) : "",
    options: (rules.options ?? []).map((option) =>
      createOptionDraft(String(option)),
    ),
    showWhenEnabled: showWhen !== null,
    showWhenKey: showWhen ? normalizeAttributeKey(showWhen.key) : "",
    showWhenValue: showWhen ? firstShowWhenValue(showWhen.equals) : "",
    originalShowWhen: showWhen,
  };
}

export function attributeReferenceFromDefinition(
  attribute: AttributeDefinitionLike,
): AttributeReference {
  return {
    id: attribute.id,
    name: attribute.name,
    key: normalizeAttributeKey(attribute.key),
    dataType: normalizeDataType(attribute.dataType),
    options: getAttributeOptions(attribute.validationRules),
  };
}

export function attributeReferenceFromDraft(
  draft: AttributeDraft,
): AttributeReference {
  return {
    id: draft.localId,
    name: draft.name.trim() || draft.key.trim(),
    key: normalizeAttributeKey(draft.key),
    dataType: draft.dataType,
    options: draft.options.map((option) => option.value.trim()).filter(Boolean),
  };
}

export function buildCategoryPayload(draft: {
  name: string;
  slug: string;
  description: string;
}): CategoryPayload {
  const description = draft.description.trim();

  return {
    name: draft.name.trim(),
    slug: normalizeCategorySlug(draft.slug),
    description: description === "" ? null : description,
  };
}

function trimmedOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function parseSortOrder(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return 0;

  const parsed = Number(trimmed);

  return Number.isInteger(parsed) && parsed >= -10_000 && parsed <= 10_000
    ? parsed
    : null;
}

// undefined = campo vazio (sem regra), null = valor inválido, número = válido.
function readNumberField(value: string): number | null | undefined {
  const trimmed = value.trim();
  if (trimmed === "") return undefined;

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function readLengthField(value: string): number | null | undefined {
  const parsed = readNumberField(value);

  if (parsed === undefined || parsed === null) return parsed;

  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function buildRuleOptions(
  options: AttributeOptionDraft[],
): (string | number | boolean)[] {
  return options.map((option) => option.value.trim()).filter(Boolean);
}

export function buildValidationRules(
  draft: AttributeDraft,
): AttributeRules | null {
  const rules: AttributeRules = {};

  if (draft.dataType === "STRING") {
    const minLength = readLengthField(draft.minLength);
    const maxLength = readLengthField(draft.maxLength);

    if (typeof minLength === "number") rules.minLength = minLength;
    if (typeof maxLength === "number") rules.maxLength = maxLength;

    const options = buildRuleOptions(draft.options);
    if (options.length > 0) rules.options = options;
  }

  if (draft.dataType === "NUMBER" || draft.dataType === "INTEGER") {
    const min = readNumberField(draft.min);
    const max = readNumberField(draft.max);

    if (typeof min === "number") rules.min = min;
    if (typeof max === "number") rules.max = max;
  }

  if (draft.dataType === "ARRAY") {
    const options = buildRuleOptions(draft.options);
    if (options.length > 0) rules.options = options;
  }

  return Object.keys(rules).length > 0 ? rules : null;
}

export function coerceShowWhenValue(
  rawValue: string,
  reference: AttributeReference | undefined,
): ShowWhenValue | undefined {
  const trimmed = rawValue.trim();
  if (trimmed === "") return undefined;

  if (reference?.dataType === "BOOLEAN") {
    if (trimmed === "true") return true;
    if (trimmed === "false") return false;
    return undefined;
  }

  if (reference?.dataType === "NUMBER" || reference?.dataType === "INTEGER") {
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return trimmed;
}

export function findShowWhenReference(
  key: string,
  siblings: AttributeReference[],
): AttributeReference | undefined {
  const normalizedKey = normalizeAttributeKey(key);

  return siblings.find(
    (sibling) => normalizeAttributeKey(sibling.key) === normalizedKey,
  );
}

export function buildShowWhen(
  draft: AttributeDraft,
  siblings: AttributeReference[],
): AttributeShowWhen | null {
  if (!draft.showWhenEnabled) return null;

  const key = normalizeAttributeKey(draft.showWhenKey);
  if (!key) return null;

  const reference = findShowWhenReference(key, siblings);
  const equals = coerceShowWhenValue(draft.showWhenValue, reference);

  if (equals === undefined) return null;

  const original = draft.originalShowWhen;

  if (
    original &&
    Array.isArray(original.equals) &&
    normalizeAttributeKey(original.key) === key &&
    draft.showWhenValue === firstShowWhenValue(original.equals)
  ) {
    return { key, equals: original.equals };
  }

  return { key, equals };
}

export function buildAttributePayload(
  draft: AttributeDraft,
  siblings: AttributeReference[] = [],
): AttributePayload {
  return {
    name: draft.name.trim(),
    key: normalizeAttributeKey(draft.key),
    dataType: draft.dataType,
    unit: trimmedOrNull(draft.unit),
    isRequired: draft.isRequired,
    isFilterable: draft.isFilterable,
    validationRules: buildValidationRules(draft),
    group: trimmedOrNull(draft.group),
    helpText: trimmedOrNull(draft.helpText),
    placeholder: trimmedOrNull(draft.placeholder),
    sortOrder: parseSortOrder(draft.sortOrder) ?? 0,
    showWhen: buildShowWhen(draft, siblings),
    offerLabel: trimmedOrNull(draft.offerLabel),
    needLabel: trimmedOrNull(draft.needLabel),
  };
}

export type DraftIssueCode =
  | "nameTooShort"
  | "slugRequired"
  | "attributeNameTooShort"
  | "attributeKeyRequired"
  | "attributeKeyInvalid"
  | "attributeKeyDuplicate"
  | "sortOrderInvalid"
  | "numberInvalid"
  | "lengthInvalid"
  | "minMaxOrder"
  | "lengthOrder"
  | "optionValueRequired"
  | "optionsLimit"
  | "showWhenKeyRequired"
  | "showWhenKeyNotFound"
  | "showWhenSelf"
  | "showWhenValueRequired"
  | "showWhenValueInvalid";

export type AttributeDraftField =
  | "name"
  | "key"
  | "dataType"
  | "unit"
  | "group"
  | "sortOrder"
  | "min"
  | "max"
  | "minLength"
  | "maxLength"
  | "options"
  | "showWhenKey"
  | "showWhenValue";

export type DraftIssue = {
  field: AttributeDraftField | "slug";
  code: DraftIssueCode;
};

export function validateAttributeDraft(
  draft: AttributeDraft,
  siblings: AttributeReference[] = [],
): DraftIssue[] {
  const issues: DraftIssue[] = [];

  if (draft.name.trim().length < 2) {
    issues.push({ field: "name", code: "attributeNameTooShort" });
  }

  const key = normalizeAttributeKey(draft.key);

  if (!key) {
    issues.push({ field: "key", code: "attributeKeyRequired" });
  } else if (!/^[a-z][a-zA-Z0-9]*$/.test(key)) {
    issues.push({ field: "key", code: "attributeKeyInvalid" });
  } else if (
    siblings.some((sibling) => normalizeAttributeKey(sibling.key) === key)
  ) {
    issues.push({ field: "key", code: "attributeKeyDuplicate" });
  }

  if (parseSortOrder(draft.sortOrder) === null) {
    issues.push({ field: "sortOrder", code: "sortOrderInvalid" });
  }

  if (draft.dataType === "STRING") {
    const minLength = readLengthField(draft.minLength);
    const maxLength = readLengthField(draft.maxLength);

    if (minLength === null) {
      issues.push({ field: "minLength", code: "lengthInvalid" });
    }
    if (maxLength === null) {
      issues.push({ field: "maxLength", code: "lengthInvalid" });
    }
    if (
      typeof minLength === "number" &&
      typeof maxLength === "number" &&
      minLength > maxLength
    ) {
      issues.push({ field: "maxLength", code: "lengthOrder" });
    }
  }

  if (draft.dataType === "NUMBER" || draft.dataType === "INTEGER") {
    const min = readNumberField(draft.min);
    const max = readNumberField(draft.max);

    if (min === null) {
      issues.push({ field: "min", code: "numberInvalid" });
    }
    if (max === null) {
      issues.push({ field: "max", code: "numberInvalid" });
    }
    if (typeof min === "number" && typeof max === "number" && min > max) {
      issues.push({ field: "max", code: "minMaxOrder" });
    }
  }

  if (draft.dataType === "STRING" || draft.dataType === "ARRAY") {
    if (draft.options.length > 100) {
      issues.push({ field: "options", code: "optionsLimit" });
    }
    if (draft.options.some((option) => option.value.trim() === "")) {
      issues.push({ field: "options", code: "optionValueRequired" });
    }
  }

  if (draft.showWhenEnabled) {
    const selectedKey = normalizeAttributeKey(draft.showWhenKey);
    const ownKey = normalizeAttributeKey(draft.key);

    if (!selectedKey) {
      issues.push({ field: "showWhenKey", code: "showWhenKeyRequired" });
    } else if (ownKey && selectedKey === ownKey) {
      issues.push({ field: "showWhenKey", code: "showWhenSelf" });
    } else {
      const reference = findShowWhenReference(selectedKey, siblings);

      if (!reference) {
        issues.push({ field: "showWhenKey", code: "showWhenKeyNotFound" });
      } else if (draft.showWhenValue.trim() === "") {
        issues.push({ field: "showWhenValue", code: "showWhenValueRequired" });
      } else if (
        coerceShowWhenValue(draft.showWhenValue, reference) === undefined
      ) {
        issues.push({ field: "showWhenValue", code: "showWhenValueInvalid" });
      }
    }
  }

  return issues;
}

export type CategoryDraftValidation = {
  categoryIssues: DraftIssue[];
  attributeIssues: Record<string, DraftIssue[]>;
  hasErrors: boolean;
};

export function validateCategoryDraft(draft: {
  name: string;
  slug: string;
  attributes: AttributeDraft[];
}): CategoryDraftValidation {
  const categoryIssues: DraftIssue[] = [];

  if (draft.name.trim().length < 2) {
    categoryIssues.push({ field: "name", code: "nameTooShort" });
  }

  if (!normalizeCategorySlug(draft.slug)) {
    categoryIssues.push({ field: "slug", code: "slugRequired" });
  }

  const attributeIssues: Record<string, DraftIssue[]> = {};

  draft.attributes.forEach((attribute, index) => {
    const previous = draft.attributes
      .slice(0, index)
      .map(attributeReferenceFromDraft);
    const issues = validateAttributeDraft(attribute, previous);

    if (issues.length > 0) {
      attributeIssues[attribute.localId] = issues;
    }
  });

  return {
    categoryIssues,
    attributeIssues,
    hasErrors:
      categoryIssues.length > 0 || Object.keys(attributeIssues).length > 0,
  };
}

export function nextAttributeSortOrder(
  attributes: { sortOrder: string | number }[],
): number {
  const values = attributes
    .map((attribute) =>
      typeof attribute.sortOrder === "number"
        ? attribute.sortOrder
        : parseSortOrder(attribute.sortOrder),
    )
    .filter((value): value is number => value !== null);

  return Math.max(0, ...values) + 10;
}

export function collectGroupSuggestions(
  attributes: { group: string | null }[],
): string[] {
  return [
    ...new Set(
      attributes
        .map((attribute) => attribute.group?.trim() ?? "")
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b));
}

export type GroupedAttributes<T> = {
  group: string | null;
  attributes: T[];
};

export function sortAttributes<T extends { name: string; sortOrder: number }>(
  attributes: T[],
): T[] {
  return [...attributes].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
  );
}

export function groupAttributes<
  T extends { name: string; group: string | null; sortOrder: number },
>(attributes: T[]): GroupedAttributes<T>[] {
  const sorted = sortAttributes(attributes);
  const groups = new Map<string | null, T[]>();

  for (const attribute of sorted) {
    const group = attribute.group?.trim() || null;
    const current = groups.get(group);

    if (current) {
      current.push(attribute);
    } else {
      groups.set(group, [attribute]);
    }
  }

  return [...groups.entries()].map(([group, groupedAttributes]) => ({
    group,
    attributes: groupedAttributes,
  }));
}
