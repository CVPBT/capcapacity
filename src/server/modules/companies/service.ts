import type { PrismaClient } from "@/generated/prisma/client";
import { canSeeCompanyWebsite } from "@/server/modules/companies/contact-access";
import {
  type MarketCompanyBlindProfile,
  type MarketCompanyProfile,
  toMarketOrganization,
  viewerHasMarketIdentityAccess,
} from "@/server/modules/companies/market-profile";

type ListingSummary = {
  id: string;
  title: string;
  category: { name: string; slug: string };
};

export type PublicCompanyProfile = MarketCompanyProfile;

export type PublicCompany =
  | {
      id: string;
      identified: true;
      name: string;
      slug: string;
      createdAt: Date;
      profile: PublicCompanyProfile | null;
      offers: ListingSummary[];
      needs: ListingSummary[];
    }
  | {
      id: string;
      identified: false;
      blindProfile: MarketCompanyBlindProfile;
    };

export async function getPublicCompany(
  db: PrismaClient,
  slug: string,
  viewerOrganizationId?: string | null,
): Promise<PublicCompany | null> {
  const [company, identify] = await Promise.all([
    db.organization.findUnique({
      where: { slug },
      select: {
        id: true,
        name: true,
        slug: true,
        createdAt: true,
        metadata: true,
        profile: {
          select: {
            description: true,
            website: true,
            city: true,
            region: true,
          },
        },
        offers: {
          where: { status: "ACTIVE" },
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            title: true,
            category: { select: { name: true, slug: true } },
          },
        },
        needs: {
          where: { status: "ACTIVE" },
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            title: true,
            category: { select: { name: true, slug: true } },
          },
        },
      },
    }),
    viewerHasMarketIdentityAccess(db, viewerOrganizationId),
  ]);

  if (!company) {
    return null;
  }

  if (!identify) {
    const market = toMarketOrganization(company, { identify: false });

    if (market.identified) {
      // Defensive: the branch above is selected by the same flag.
      return null;
    }

    return {
      id: market.id,
      identified: false,
      blindProfile: market.blindProfile,
    };
  }

  const canSeeWebsite = await canSeeCompanyWebsite(
    db,
    viewerOrganizationId,
    company.id,
  );

  return {
    id: company.id,
    identified: true,
    name: company.name,
    slug: company.slug,
    createdAt: company.createdAt,
    profile: company.profile
      ? {
          ...company.profile,
          website: canSeeWebsite ? company.profile.website : null,
        }
      : null,
    offers: company.offers,
    needs: company.needs,
  };
}
