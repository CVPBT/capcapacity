import type { AttributeDataType } from "@/server/modules/categories/attributes";

export type ScoringDefinition = {
  key: string;
  name: string;
  dataType: AttributeDataType;
  unit?: string | null;
  isRequired: boolean;
};

export type ScoringListing = {
  attributes: unknown;
  /** ISO 3166-2 region code of the listing's organization. */
  region?: string | null;
  city?: string | null;
};

export type MatchFactorStatus = "match" | "partial" | "mismatch" | "unknown";

export type MatchFactor = {
  key: string;
  label: string;
  dataType: AttributeDataType;
  unit: string | null;
  required: boolean;
  value: number | null;
  offerValue: unknown;
  needValue: unknown;
  weight: number;
  status: MatchFactorStatus;
  params: Record<string, unknown>;
};

export type MatchRegionFactor = {
  offerRegion: string | null;
  needRegion: string | null;
  /** null when at least one side has no region. */
  sameRegion: boolean | null;
  bonus: number;
};

export type MatchExplanation = {
  compatibility: number;
  coverage: number;
  confidence: number;
  // Ordena os resultados penalizando a baixa cobertura (ver scorePair).
  rankingScore: number;
  factors: MatchFactor[];
  region: MatchRegionFactor;
};

export type MatchScore = {
  compatibilityScore: number;
  coverageScore: number;
  confidenceScore: number;
  rankingScore: number;
  explanation: MatchExplanation;
};

function isEmpty(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

function readAttributes(listing: ScoringListing): Record<string, unknown> {
  if (!listing.attributes || typeof listing.attributes !== "object") {
    return {};
  }

  return listing.attributes as Record<string, unknown>;
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function isCapacityKey(key: string): boolean {
  return /capacity|capacidade|area|available|disponivel|stock|quantity|quantidade/i.test(
    key,
  );
}

function isMinimumKey(key: string): boolean {
  return /minimum|minimo|min\b|moq/i.test(key);
}

function round(value: number): number {
  return Number(value.toFixed(3));
}

function clamp(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function compareValues(
  key: string,
  dataType: AttributeDataType,
  offerValue: unknown,
  needValue: unknown,
): number | null {
  switch (dataType) {
    case "ARRAY": {
      if (!Array.isArray(offerValue) || !Array.isArray(needValue)) {
        return null;
      }

      const offered = new Set(
        offerValue.map((item) => normalize(String(item))),
      );
      const required = [
        ...new Set(needValue.map((item) => normalize(String(item)))),
      ];

      if (required.length === 0) {
        return null;
      }

      return clamp(
        required.filter((item) => offered.has(item)).length / required.length,
      );
    }
    case "NUMBER":
    case "INTEGER": {
      if (typeof offerValue !== "number" || typeof needValue !== "number") {
        return null;
      }

      if (isMinimumKey(key)) {
        if (offerValue <= 0) return 1;
        return clamp(needValue / offerValue);
      }

      if (isCapacityKey(key)) {
        if (needValue <= 0) return 1;
        return clamp(offerValue / needValue);
      }

      const scale = Math.max(Math.abs(offerValue), Math.abs(needValue), 1);
      return clamp(1 - Math.abs(offerValue - needValue) / scale);
    }
    case "BOOLEAN": {
      if (typeof offerValue !== "boolean" || typeof needValue !== "boolean") {
        return null;
      }

      if (needValue === false) return 1;
      return offerValue === true ? 1 : 0;
    }
    case "DATE": {
      const offerDate = Date.parse(String(offerValue));
      const needDate = Date.parse(String(needValue));

      if (Number.isNaN(offerDate) || Number.isNaN(needDate)) {
        return null;
      }

      // A disponibilidade da oferta tem de começar até à data necessária.
      return offerDate <= needDate ? 1 : 0;
    }
    case "OBJECT": {
      return JSON.stringify(offerValue) === JSON.stringify(needValue) ? 1 : 0;
    }
    default: {
      const offered = normalize(String(offerValue));
      const required = normalize(String(needValue));

      if (offered === required) return 1;
      if (offered.includes(required) || required.includes(offered)) return 0.7;
      return 0;
    }
  }
}

function statusOf(value: number | null): MatchFactorStatus {
  if (value === null) return "unknown";
  if (value >= 0.999) return "match";
  if (value <= 0.001) return "mismatch";
  return "partial";
}

function isHardFailure(
  definition: ScoringDefinition,
  value: number | null,
  factorStatus: MatchFactorStatus,
): boolean {
  if (!definition.isRequired || value === null) {
    return false;
  }

  if (factorStatus === "mismatch") {
    return true;
  }

  if (definition.dataType === "ARRAY" && value < 1) {
    return true;
  }

  if (
    (definition.dataType === "NUMBER" || definition.dataType === "INTEGER") &&
    isCapacityKey(definition.key) &&
    value < 1
  ) {
    return true;
  }

  return false;
}

// Pontua um par oferta/necessidade. Devolve `null` quando um requisito
// obrigatório falha (o candidato é excluído) ou quando não há nenhum fator
// avaliável (sem definições de atributos ou sem valores conhecidos).
export function scorePair(
  offer: ScoringListing,
  need: ScoringListing,
  definitions: ScoringDefinition[],
): MatchScore | null {
  if (definitions.length === 0) {
    return null;
  }

  const offerAttributes = readAttributes(offer);
  const needAttributes = readAttributes(need);

  const factors: MatchFactor[] = [];
  let knownWeight = 0;
  let totalWeight = 0;
  let weightedSum = 0;

  for (const definition of definitions) {
    const weight = definition.isRequired ? 1.5 : 1;
    const offerValue = offerAttributes[definition.key];
    const needValue = needAttributes[definition.key];
    totalWeight += weight;

    const value =
      isEmpty(offerValue) || isEmpty(needValue)
        ? null
        : compareValues(
            definition.key,
            definition.dataType,
            offerValue,
            needValue,
          );

    const factorStatus = statusOf(value);

    if (isHardFailure(definition, value, factorStatus)) {
      return null;
    }

    if (value !== null) {
      knownWeight += weight;
      weightedSum += weight * value;
    }

    factors.push({
      key: definition.key,
      label: definition.name,
      dataType: definition.dataType,
      unit: definition.unit ?? null,
      required: definition.isRequired,
      value: value === null ? null : round(value),
      offerValue: isEmpty(offerValue) ? null : offerValue,
      needValue: isEmpty(needValue) ? null : needValue,
      weight,
      status: factorStatus,
      params: {},
    });
  }

  if (knownWeight === 0) {
    return null;
  }

  const compatibility = weightedSum / knownWeight;
  const coverage = totalWeight > 0 ? knownWeight / totalWeight : 0;
  const confidence = coverage;

  // Ranking: a compatibilidade pesa sempre pelo menos 60%, e os restantes 40%
  // escalam com a cobertura. Assim um par esparso "perfeito" não ultrapassa um
  // par completo com compatibilidade ligeiramente inferior.
  const baseRanking = compatibility * (0.6 + 0.4 * coverage);

  // Região é apenas um desempate: nunca filtra nem altera a compatibilidade.
  const offerRegion = offer.region?.trim().toUpperCase() || null;
  const needRegion = need.region?.trim().toUpperCase() || null;
  const sameRegion =
    offerRegion && needRegion ? offerRegion === needRegion : null;
  const regionBonus = sameRegion ? 0.03 : 0;
  const ranking = baseRanking + regionBonus;

  return {
    compatibilityScore: round(compatibility),
    coverageScore: round(coverage),
    confidenceScore: round(confidence),
    rankingScore: round(ranking),
    explanation: {
      compatibility: round(compatibility),
      coverage: round(coverage),
      confidence: round(confidence),
      rankingScore: round(ranking),
      factors,
      region: {
        offerRegion,
        needRegion,
        sameRegion,
        bonus: regionBonus,
      },
    },
  };
}
