import { isAttributeVisible } from "@/lib/listing-attributes";

export type AttributeDataType =
  | "STRING"
  | "NUMBER"
  | "INTEGER"
  | "BOOLEAN"
  | "ARRAY"
  | "OBJECT"
  | "DATE";

export type AttributeDefinitionInput = {
  key: string;
  dataType: AttributeDataType;
  isRequired: boolean;
  validationRules?: unknown;
  group?: string | null;
  helpText?: string | null;
  placeholder?: string | null;
  sortOrder?: number | null;
  showWhen?: unknown;
  offerLabel?: string | null;
  needLabel?: string | null;
};

type Rules = {
  min?: number;
  max?: number;
  options?: unknown[];
  minLength?: number;
  maxLength?: number;
};

export class AttributeValidationError extends Error {
  readonly fieldErrors: Record<string, string>;

  constructor(fieldErrors: Record<string, string>) {
    super("Atributos inválidos");
    this.name = "AttributeValidationError";
    this.fieldErrors = fieldErrors;
  }
}

function readRules(value: unknown): Rules {
  if (!value || typeof value !== "object") {
    return {};
  }

  const record = value as Record<string, unknown>;

  return {
    min: typeof record.min === "number" ? record.min : undefined,
    max: typeof record.max === "number" ? record.max : undefined,
    options: Array.isArray(record.options) ? record.options : undefined,
    minLength:
      typeof record.minLength === "number" ? record.minLength : undefined,
    maxLength:
      typeof record.maxLength === "number" ? record.maxLength : undefined,
  };
}

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

// Valida os atributos contra as definições da categoria.
// Devolve apenas as chaves definidas (ignora desconhecidas) ou lança
// `AttributeValidationError` com os erros por campo.
//
// `existingAttributes` permite preservar valores legacy que já estavam
// guardados (por exemplo, um `storageType` antigo que deixou de estar nas
// opções). O valor só é aceite se for exatamente o mesmo; não abre a porta a
// novos valores inválidos.
export function validateAttributes(
  definitions: AttributeDefinitionInput[],
  attributes: Record<string, unknown>,
  options?: { existingAttributes?: Record<string, unknown> | null },
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  const existing = options?.existingAttributes ?? {};

  for (const definition of definitions) {
    // Campos escondidos por `showWhen` não são exigidos nem guardados: o
    // formulário também deixa de os enviar quando a condição não se cumpre.
    if (!isAttributeVisible(definition, attributes)) {
      continue;
    }

    const value = attributes[definition.key];

    if (isEmpty(value)) {
      if (definition.isRequired) {
        errors[definition.key] = "Obrigatório";
      }
      continue;
    }

    const rules = readRules(definition.validationRules);

    switch (definition.dataType) {
      case "STRING": {
        if (typeof value !== "string") {
          errors[definition.key] = "Deve ser texto";
          break;
        }
        if (rules.minLength !== undefined && value.length < rules.minLength) {
          errors[definition.key] = `Mínimo de ${rules.minLength} caracteres`;
        }
        if (rules.maxLength !== undefined && value.length > rules.maxLength) {
          errors[definition.key] = `Máximo de ${rules.maxLength} caracteres`;
        }
        if (
          rules.options &&
          !rules.options.includes(value) &&
          !sameValue(value, existing[definition.key])
        ) {
          errors[definition.key] = "Valor não permitido";
        }
        break;
      }
      case "NUMBER":
      case "INTEGER": {
        if (typeof value !== "number" || Number.isNaN(value)) {
          errors[definition.key] = "Deve ser numérico";
          break;
        }
        if (definition.dataType === "INTEGER" && !Number.isInteger(value)) {
          errors[definition.key] = "Deve ser inteiro";
          break;
        }
        if (rules.min !== undefined && value < rules.min) {
          errors[definition.key] = `Mínimo ${rules.min}`;
        }
        if (rules.max !== undefined && value > rules.max) {
          errors[definition.key] = `Máximo ${rules.max}`;
        }
        break;
      }
      case "BOOLEAN": {
        if (typeof value !== "boolean") {
          errors[definition.key] = "Deve ser booleano";
        }
        break;
      }
      case "ARRAY": {
        if (!Array.isArray(value)) {
          errors[definition.key] = "Deve ser uma lista";
          break;
        }
        if (
          rules.options &&
          value.some((item) => !rules.options?.includes(item)) &&
          !sameValue(value, existing[definition.key])
        ) {
          errors[definition.key] = "Contém valores não permitidos";
        }
        break;
      }
      case "OBJECT": {
        if (
          typeof value !== "object" ||
          value === null ||
          Array.isArray(value)
        ) {
          errors[definition.key] = "Deve ser um objeto";
        }
        break;
      }
      case "DATE": {
        if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
          errors[definition.key] = "Data inválida";
        }
        break;
      }
      default: {
        errors[definition.key] = "Tipo desconhecido";
      }
    }

    if (!errors[definition.key]) {
      result[definition.key] = value;
    }
  }

  if (Object.keys(errors).length > 0) {
    throw new AttributeValidationError(errors);
  }

  return result;
}
