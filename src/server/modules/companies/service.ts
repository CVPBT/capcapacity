import type { PrismaClient } from "@/generated/prisma/client";
import {
  type MarketCompanyBlindProfile,
  toMarketOrganization,
} from "@/server/modules/companies/market-profile";
import {
  getCompanyFeedbackSummary,
  type PublicReputationSummary,
  toPublicReputationSummary,
} from "@/server/modules/feedback/service";

type ListingSummary = {
  id: string;
  title: string;
  category: { name: string; slug: string };
};

/**
 * Public company page. Like the market, it only exposes country and
 * certifications; the real identity is revealed exclusively in an accepted
 * introduction between the two companies.
 */
export type PublicCompany = {
  id: string;
  identified: false;
  blindProfile: MarketCompanyBlindProfile;
  reputation: PublicReputationSummary;
  offers: ListingSummary[];
  needs: ListingSummary[];
};

export async function getPublicCompany(
  db: PrismaClient,
  slug: string,
  _viewerOrganizationId?: string | null,
): Promise<PublicCompany | null> {
  const company = await db.organization.findUnique({
    where: { slug },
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
  });

  if (!company) {
    return null;
  }

  const market = toMarketOrganization(company);

  if (market.identified) {
    // Defensive: the public projection never identifies the company.
    return null;
  }

  const reputation = toPublicReputationSummary(
    await getCompanyFeedbackSummary(db, company.id),
  );

  return {
    id: market.id,
    identified: false,
    blindProfile: market.blindProfile,
    reputation,
    offers: company.offers,
    needs: company.needs,
  };
}
