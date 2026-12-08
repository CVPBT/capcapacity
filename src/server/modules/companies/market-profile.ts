/**
 * Public market projection. Company identity is never part of the market
 * payload: viewers only see the country and certifications of the company.
 * The real identity is revealed exclusively in an accepted introduction
 * between the two companies.
 */
export type MarketCompanyProfile = {
  description: string | null;
  website: string | null;
  city: string | null;
  region: string | null;
};

export type MarketCompanyBlindProfile = {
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
    country: normalizeCountry(metadata.country),
    certifications: normalizeCertifications(metadata.certifications),
  };
}

export function toMarketOrganization(
  row: MarketOrganizationRow,
): MarketOrganization {
  return {
    id: row.id,
    identified: false,
    blindProfile: blindProfile(row),
  };
}
