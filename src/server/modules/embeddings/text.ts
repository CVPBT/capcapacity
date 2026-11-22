import { createHash } from "node:crypto";

/**
 * Versão do template de texto. Faz parte do `contentHash`; mudar o
 * template (ordem, prefixo, allowlist) obriga a re-embedar.
 */
export const EMBEDDING_TEMPLATE_VERSION = "listing-passage-v1";

/**
 * Prefixo exigido pelo multilingual-e5-small para documentos.
 * A consulta usa `query: ` (ver provider local).
 */
export const DOCUMENT_PREFIX = "passage:";

/** Tamanho máximo de texto enviado ao modelo (512 tokens no e5-small). */
const MAX_TEXT_CHARS = 6_000;

/**
 * Allowlist de atributos que podem entrar no texto a embedar. A lista é
 * intencionalmente fechada: chaves desconhecidas (incluindo notas internas,
 * contactos e identificadores fiscais) nunca são indexadas.
 */
export const PUBLIC_ATTRIBUTE_KEYS: ReadonlySet<string> = new Set([
  "areaM2",
  "availability",
  "availableArea",
  "capacity",
  "capacityPallets",
  "capacityTons",
  "certification",
  "certifications",
  "condition",
  "containers",
  "equipmentCondition",
  "equipmentType",
  "frostFree",
  "leadTime",
  "leadTimeDays",
  "location",
  "material",
  "materials",
  "minimumOrderQuantity",
  "monthlyCapacity",
  "noFrost",
  "palletCapacity",
  "pallets",
  "productionType",
  "region",
  "sector",
  "shifts",
  "storageType",
  "temperature",
  "temperatureControlled",
  "temperatureMax",
  "temperatureMin",
  "tonnage",
  "turns",
]);

export type EmbeddingListingInput = {
  title: string;
  description?: string | null;
  categoryName?: string | null;
  attributes?: unknown;
};

export type BuildEmbeddingTextArgs = EmbeddingListingInput & {
  model: string;
  modelRevision: string;
};

export type BuiltEmbeddingText = {
  /** Texto canónico com prefixo `passage:`. */
  text: string;
  /** SHA-256 hex do texto normalizado + modelo + revisão + template. */
  contentHash: string;
  templateVersion: string;
  /** Indica se alguma PII foi substituída. */
  redacted: boolean;
};

type Redaction = { pattern: RegExp; replacement: string };

/**
 * Redações aplicadas antes de qualquer embedding. A ordem importa:
 * IBAN/email primeiro, depois NIF/telefone e, por fim, sequências de
 * 9 dígitos que possam ser NIF ou telefone sem rótulo.
 */
const REDACTIONS: readonly Redaction[] = [
  {
    pattern: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    replacement: "[email]",
  },
  {
    pattern:
      /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}(?:[ ]?[A-Z0-9]{1,4})?\b/gi,
    replacement: "[iban]",
  },
  {
    pattern: /\b(?:NIF|NIPC|contribuinte|vat(?: number)?)\s*[:#-]?\s*\d{9}\b/gi,
    replacement: "[nif]",
  },
  {
    pattern: /\b(?:\+?351[\s.-]?)?(?:2\d{2}|9\d{2})[\s.-]?\d{3}[\s.-]?\d{3}\b/g,
    replacement: "[telefone]",
  },
  {
    pattern: /\b\d{3}[ .-]\d{3}[ .-]\d{3}\b/g,
    replacement: "[telefone]",
  },
  {
    pattern: /\b\d{9}\b/g,
    replacement: "[numero]",
  },
];

export function redactPII(value: string): string {
  let output = value;

  for (const { pattern, replacement } of REDACTIONS) {
    output = output.replace(pattern, replacement);
  }

  return output;
}

function normalizeText(value: string): string {
  return value.normalize("NFC").replace(/\s+/g, " ").trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatAttributeValue(value: unknown): string | null {
  if (typeof value === "string") {
    const normalized = value.trim();
    return normalized.length > 0 ? normalized : null;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : null;
  }

  if (typeof value === "boolean") {
    return value ? "sim" : "não";
  }

  if (Array.isArray(value)) {
    const parts = value
      .map((entry) => formatAttributeValue(entry))
      .filter((entry): entry is string => entry !== null);

    return parts.length > 0 ? parts.join(", ") : null;
  }

  // Objetos aninhados são ignorados: podem conter notas internas ou PII.
  return null;
}

export function formatPublicAttributes(attributes: unknown): string {
  if (!isRecord(attributes)) {
    return "";
  }

  const entries: string[] = [];

  for (const key of Object.keys(attributes).sort()) {
    if (!PUBLIC_ATTRIBUTE_KEYS.has(key)) {
      continue;
    }

    const formatted = formatAttributeValue(attributes[key]);

    if (formatted) {
      entries.push(`${key}: ${formatted}`);
    }
  }

  return entries.join("; ");
}

/**
 * Constrói o texto canónico de uma listagem para embedding.
 *
 * O texto é composto apenas por título, descrição, nome da categoria e
 * atributos da allowlist. A PII é redigida antes da normalização e o hash
 * cobre o texto final, o modelo, a revisão e a versão do template.
 */
export function buildEmbeddingText(
  args: BuildEmbeddingTextArgs,
): BuiltEmbeddingText {
  const title = args.title.trim();
  const description = args.description?.trim() ?? "";
  const category = args.categoryName?.trim() ?? "";
  const attributes = formatPublicAttributes(args.attributes);

  const sections: string[] = [`${DOCUMENT_PREFIX} ${title}`];

  if (description) {
    sections.push(description);
  }

  if (category) {
    sections.push(`Categoria: ${category}`);
  }

  if (attributes) {
    sections.push(`Atributos: ${attributes}`);
  }

  const raw = sections.join(". ");
  const redacted = redactPII(raw);
  const normalized = normalizeText(redacted).slice(0, MAX_TEXT_CHARS);
  const contentHash = createHash("sha256")
    .update(
      JSON.stringify({
        template: EMBEDDING_TEMPLATE_VERSION,
        model: args.model,
        modelRevision: args.modelRevision,
        text: normalized,
      }),
    )
    .digest("hex");

  return {
    text: normalized,
    contentHash,
    templateVersion: EMBEDDING_TEMPLATE_VERSION,
    redacted: redacted !== raw,
  };
}
