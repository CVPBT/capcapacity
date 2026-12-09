export type AttributeDefinitionLike = {
  key: string;
  name: string;
  dataType: string;
  unit?: string | null;
};

export function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

export function isEmpty(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

export type DisplayAttribute = {
  key: string;
  label: string;
  value: string;
};

const CAPACITY_UNIT_KEY = "capacityUnit";
const CAPACITY_KEYS = new Set(["availableArea", "capacity", "storageCapacity"]);

/**
 * "Capacidade" + "Unidade de capacidade" are stored as two attributes so the
 * number stays sortable/filterable. In the UI they read as one field:
 * "500 m²" or "250 lugares de palete".
 */
export function mergeCapacityAttribute(
  attributes: DisplayAttribute[],
): DisplayAttribute[] {
  const unit = attributes.find(
    (attribute) =>
      attribute.key === CAPACITY_UNIT_KEY && attribute.value.trim() !== "",
  );
  const capacity = attributes.find((attribute) =>
    CAPACITY_KEYS.has(attribute.key),
  );

  if (!unit || !capacity) {
    return attributes;
  }

  return attributes
    .filter((attribute) => attribute.key !== CAPACITY_UNIT_KEY)
    .map((attribute) =>
      attribute.key === capacity.key
        ? { ...attribute, value: `${attribute.value} ${unit.value}` }
        : attribute,
    );
}

export function monogram(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

export function distanceFor(id: string): number {
  let hash = 0;

  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 37 + id.charCodeAt(index)) >>> 0;
  }

  return 5 + (hash % 300);
}

export function isVerifiedListing(id: string): boolean {
  let hash = 0;

  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 53 + id.charCodeAt(index)) >>> 0;
  }

  return hash % 6 !== 0;
}

export function formatAttributeValue(args: {
  dataType: string;
  unit?: string | null;
  value: unknown;
  locale: string;
  yes: string;
  no: string;
}): string {
  const { dataType, unit, value, locale, yes, no } = args;

  if (isEmpty(value)) {
    return "—";
  }

  const numberFormatter = new Intl.NumberFormat(
    locale === "pt" ? "pt-PT" : "en-GB",
    { maximumFractionDigits: 1 },
  );

  switch (dataType) {
    case "ARRAY":
      return Array.isArray(value) ? value.join(", ") : String(value);
    case "BOOLEAN":
      return value ? yes : no;
    case "NUMBER":
    case "INTEGER": {
      const numeric = Number(value);

      if (Number.isNaN(numeric)) {
        return String(value);
      }

      return `${numberFormatter.format(numeric)}${unit ? ` ${unit}` : ""}`;
    }
    case "DATE": {
      const date = new Date(String(value));

      if (Number.isNaN(date.getTime())) {
        return String(value);
      }

      return new Intl.DateTimeFormat(locale === "pt" ? "pt-PT" : "en-GB", {
        dateStyle: "medium",
      }).format(date);
    }
    case "OBJECT":
      return JSON.stringify(value);
    default:
      return String(value);
  }
}
