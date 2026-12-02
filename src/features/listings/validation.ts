import {
  type AttributeOption,
  attributeOptions,
  isAttributeVisible,
} from "@/lib/listing-attributes";

export type ListingFormError =
  | "required"
  | "title"
  | "option"
  | "number"
  | "range"
  | "length";

export type ListingFormErrors = Record<string, ListingFormError>;

export type ListingAttributeDefinition = {
  key: string;
  dataType: string;
  isRequired: boolean;
  /** Só é necessário para `showWhen`; definições antigas podem omitir. */
  validationRules?: unknown;
  /** Condição de visibilidade. Invisível = não validar e não enviar. */
  showWhen?: unknown;
};

type Rules = {
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRules(value: unknown): Rules {
  if (!isRecord(value)) {
    return {};
  }

  return {
    min: typeof value.min === "number" ? value.min : undefined,
    max: typeof value.max === "number" ? value.max : undefined,
    minLength:
      typeof value.minLength === "number" ? value.minLength : undefined,
    maxLength:
      typeof value.maxLength === "number" ? value.maxLength : undefined,
  };
}

// Um valor vazio para efeitos de obrigatoriedade. `false` e `0` são valores
// válidos; listas vazias não contam como preenchidas.
export function isMissingAttributeValue(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

function matchesOption(option: AttributeOption, value: unknown): boolean {
  return option === value || String(option) === String(value);
}

function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function validateValue(
  definition: ListingAttributeDefinition,
  value: unknown,
  existingValue?: unknown,
): ListingFormError | null {
  const options = attributeOptions(definition);
  const rules = readRules(definition.validationRules);

  switch (definition.dataType) {
    case "STRING": {
      if (typeof value !== "string") {
        return "option";
      }

      if (
        options.length > 0 &&
        !options.some((option) => option === value) &&
        !sameValue(value, existingValue)
      ) {
        return "option";
      }

      if (rules.minLength !== undefined && value.length < rules.minLength) {
        return "length";
      }

      if (rules.maxLength !== undefined && value.length > rules.maxLength) {
        return "length";
      }

      return null;
    }
    case "ARRAY": {
      if (!Array.isArray(value)) {
        return "option";
      }

      if (
        options.length > 0 &&
        !value.every((entry) =>
          options.some((option) => matchesOption(option, entry)),
        ) &&
        !sameValue(value, existingValue)
      ) {
        return "option";
      }

      return null;
    }
    case "NUMBER":
    case "INTEGER": {
      if (typeof value !== "number" || Number.isNaN(value)) {
        return "number";
      }

      if (definition.dataType === "INTEGER" && !Number.isInteger(value)) {
        return "number";
      }

      if (
        (rules.min !== undefined && value < rules.min) ||
        (rules.max !== undefined && value > rules.max)
      ) {
        return "range";
      }

      return null;
    }
    default:
      return null;
  }
}

/**
 * Remove do payload os campos que `showWhen` esconde. Valores de chaves
 * desconhecidas são mantidos (o servidor ignora-os); campos escondidos nunca
 * são validados nem enviados.
 */
export function pickVisibleAttributeValues(args: {
  definitions: ListingAttributeDefinition[];
  attributes: Record<string, unknown>;
}): Record<string, unknown> {
  const hidden = new Set(
    args.definitions
      .filter((definition) => !isAttributeVisible(definition, args.attributes))
      .map((definition) => definition.key),
  );

  if (hidden.size === 0) {
    return { ...args.attributes };
  }

  return Object.fromEntries(
    Object.entries(args.attributes).filter(([key]) => !hidden.has(key)),
  );
}

// Validação de conveniência no cliente. A validação autoritativa continua a
// ser a do servidor (validateAttributes). As chaves dos erros são os ids dos
// campos, para permitir foco direto no primeiro inválido.
export function validateListingForm(args: {
  categoryId: string;
  title: string;
  attributes: Record<string, unknown>;
  definitions: ListingAttributeDefinition[];
  /** Valores já guardados; permitem manter opções legacy sem as reescrever. */
  existingAttributes?: Record<string, unknown>;
}): ListingFormErrors {
  const errors: ListingFormErrors = {};

  if (!args.categoryId) {
    errors.categoryId = "required";
  }

  if (args.title.trim().length < 3) {
    errors.title = "title";
  }

  for (const definition of args.definitions) {
    if (!isAttributeVisible(definition, args.attributes)) continue;

    const value = args.attributes[definition.key];

    if (isMissingAttributeValue(value)) {
      if (definition.isRequired) {
        errors[`attr-${definition.key}`] = "required";
      }
      continue;
    }

    const error = validateValue(
      definition,
      value,
      args.existingAttributes?.[definition.key],
    );

    if (error) {
      errors[`attr-${definition.key}`] = error;
    }
  }

  return errors;
}
