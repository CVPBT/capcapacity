export type AttributeOption = string | number | boolean;

export type ShowWhen = {
  key: string;
  /** Valor(es) que tornam o campo visível. */
  equals: AttributeOption | AttributeOption[];
};

export type AttributeLike = {
  key: string;
  name: string;
  dataType: string;
  isRequired: boolean;
  unit?: string | null;
  validationRules?: unknown;
  group?: string | null;
  helpText?: string | null;
  placeholder?: string | null;
  sortOrder?: number | null;
  showWhen?: unknown;
  offerLabel?: string | null;
  needLabel?: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Lê `showWhen` de forma defensiva. Valores inválidos são ignorados (campo
 * sempre visível), para que uma definição antiga ou malformada nunca esconda
 * campos obrigatórios.
 */
export function parseShowWhen(value: unknown): ShowWhen | null {
  if (!isRecord(value)) {
    return null;
  }

  if (typeof value.key !== "string" || value.key.trim().length === 0) {
    return null;
  }

  const equals = value.equals;

  if (
    typeof equals === "string" ||
    typeof equals === "number" ||
    typeof equals === "boolean"
  ) {
    return { key: value.key, equals };
  }

  if (
    Array.isArray(equals) &&
    equals.length > 0 &&
    equals.every(
      (entry) =>
        typeof entry === "string" ||
        typeof entry === "number" ||
        typeof entry === "boolean",
    )
  ) {
    return { key: value.key, equals: equals as AttributeOption[] };
  }

  return null;
}

export function isAttributeVisible(
  definition: Pick<AttributeLike, "showWhen">,
  values: Record<string, unknown>,
): boolean {
  const condition = parseShowWhen(definition.showWhen);

  if (!condition) {
    return true;
  }

  const current = values[condition.key];

  if (current === undefined || current === null || current === "") {
    return false;
  }

  const expected = Array.isArray(condition.equals)
    ? condition.equals
    : [condition.equals];

  return expected.some((entry) => entry === current);
}

/** Opções declaradas em `validationRules.options`, se existirem. */
export function attributeOptions(
  definition: Pick<AttributeLike, "validationRules">,
): AttributeOption[] {
  if (!isRecord(definition.validationRules)) {
    return [];
  }

  const options = definition.validationRules.options;

  if (!Array.isArray(options)) {
    return [];
  }

  return options.filter(
    (entry): entry is AttributeOption =>
      typeof entry === "string" ||
      typeof entry === "number" ||
      typeof entry === "boolean",
  );
}

export function attributeLabel(
  definition: Pick<AttributeLike, "name" | "offerLabel" | "needLabel">,
  kind: "offer" | "need",
): string {
  const specific =
    kind === "offer" ? definition.offerLabel : definition.needLabel;

  return specific?.trim() || definition.name;
}

/**
 * Ordena por `sortOrder` e, em empate, pelo nome. Não agrupa: o formulário
 * agrupa por `group` mantendo a primeira aparição como ordem dos grupos.
 */
export function sortAttributeDefinitions<T extends AttributeLike>(
  definitions: readonly T[],
): T[] {
  return [...definitions].sort((left, right) => {
    const byOrder = (left.sortOrder ?? 0) - (right.sortOrder ?? 0);

    if (byOrder !== 0) {
      return byOrder;
    }

    return left.name.localeCompare(right.name, "pt");
  });
}
