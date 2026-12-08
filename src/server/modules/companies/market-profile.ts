import type { PrismaClient } from "@/generated/prisma/client";
import { hasActiveContract } from "@/server/modules/contracts/service";

/**
 * Market identity is contract-gated: a viewer with an active platform
 * contract sees the real company, everyone else sees a blind profile with
 * sector, size, region, country and certifications. Attribute values and the
 * listing itself stay visible to both.
 *
 * The website is stricter than identity: it remains gated by an accepted
 * introduction with revealed contacts (see `canSeeCompanyWebsite`), even for
 * contract holders.
 */
export type MarketCompanyProfile = {
  description: string | null;
  website: string | null;
  city: string | null;
  region: string | null;
};

export type MarketCompanyBlindProfile = {
  sector: string | null;
  companySize: string | null;
  region: string | null;
  country: string | null;
  certifications: string[];
};

export type MarketOrganization =
  | {
      id: string;
      identified: true;
      name: string;
      slug: string;
      profile: MarketCompanyProfile | null;
      blindProfile: null;
    }
  | {
      id: string;
      identified: false;
      blindProfile: MarketCompanyBlindProfile;
    };

export type MarketOrganizationRow = {
  id: string;
  name: string;
  slug: string;
  metadata: string | null;
  profile: MarketCompanyProfile | null;
};

export const marketOrganizationSelect = {
  select: {
    id: true,
    name: true,
    slug: true,
    metadata: true,
    profile: {
      select: {
        description: true,
        website: true,
        city: true,
        region: true,
      },
    },
  },
} as const;

const BLIND_SECTORS = new Set(["cnc", "storage", "equipment", "other"]);

const COMPANY_SIZE_ALIASES = new Map<string, string>([
  ["micro", "micro"],
  ["small", "small"],
  ["medium", "medium"],
  ["large", "large"],
  ["enterprise", "enterprise"],
  ["1-10", "micro"],
  ["11-50", "small"],
  ["51-200", "medium"],
  ["201-500", "large"],
  ["500+", "enterprise"],
]);

function parseMetadata(value: string | null): Record<string, unknown> {
  if (!value) {
    return {};
  }

  try {
    const parsed: unknown = JSON.parse(value);

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Invalid metadata is equivalent to an empty public profile.
  }

  return {};
}

function normalizeSector(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const sector = value.trim().toLowerCase();
  return BLIND_SECTORS.has(sector) ? sector : null;
}

function normalizeCompanySize(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const size = value
    .trim()
    .toLowerCase()
    .replace(/[\u2013\u2014]/g, "-");

  return COMPANY_SIZE_ALIASES.get(size) ?? null;
}

function normalizeCountry(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const country = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(country) ? country : null;
}

function normalizeCertifications(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const certifications = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && item.length <= 80);

  return [...new Set(certifications)].slice(0, 20);
}

function blindProfile(row: MarketOrganizationRow): MarketCompanyBlindProfile {
  const metadata = parseMetadata(row.metadata);

  return {
    sector: normalizeSector(metadata.sector),
    companySize: normalizeCompanySize(metadata.companySize),
    region: row.profile?.region ?? null,
    country: normalizeCountry(metadata.country),
    certifications: normalizeCertifications(metadata.certifications),
  };
}

/** Whether the viewer's active organization can see market identities. */
export async function viewerHasMarketIdentityAccess(
  db: PrismaClient,
  viewerOrganizationId: string | null | undefined,
): Promise<boolean> {
  if (!viewerOrganizationId) {
    return false;
  }

  return hasActiveContract(db, viewerOrganizationId);
}

export function toMarketOrganization(
  row: MarketOrganizationRow,
  options: { identify: boolean; canSeeWebsite?: boolean },
): MarketOrganization {
  if (!options.identify) {
    return {
      id: row.id,
      identified: false,
      blindProfile: blindProfile(row),
    };
  }

  return {
    id: row.id,
    identified: true,
    name: row.name,
    slug: row.slug,
    profile: row.profile
      ? {
          description: row.profile.description,
          website: options.canSeeWebsite ? row.profile.website : null,
          city: row.profile.city,
          region: row.profile.region,
        }
      : null,
    blindProfile: null,
  };
}
