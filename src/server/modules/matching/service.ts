import type { PrismaClient } from "@/generated/prisma/client";
import { EMPTY_PUBLIC_REPUTATION } from "@/server/modules/companies/market-profile";
import type { ProtectedContact } from "@/server/modules/contacts/parse";
import { getEmbeddingConfig } from "@/server/modules/embeddings/config";
import { loadEmbeddingVectors } from "@/server/modules/embeddings/vectors";
import {
  getPublicReputations,
  type PublicReputationSummary,
} from "@/server/modules/feedback/service";
import { isMatchingSemanticEnabled } from "./config";
import {
  type MatchExplanation,
  type MatchScore,
  type ScoringDefinition,
  scorePair,
} from "./score";
import { compareMatchRanking, cosineSimilarity } from "./semantic";

type Db = PrismaClient;

export type MatchScope = "all" | "offers" | "needs" | "offer" | "need";

export type MatchFilterListing = {
  id: string;
  title: string;
  status: string;
  category: { name: string; slug: string };
};

export type MatchIntroductionStatus =
  | "REQUESTED"
  | "ACCEPTED"
  | "DECLINED"
  | "EXPIRED"
  | "CANCELLED";

export type MatchIntroduction = {
  id: string;
  status: MatchIntroductionStatus;
  direction: "outgoing" | "incoming";
  dealId: string | null;
};

/**
 * Explicação pública do matching. A região continua a influenciar o
 * `rankingScore` internamente, mas os códigos ISO não fazem parte do payload.
 */
export type MatchPublicExplanation = Omit<MatchExplanation, "region">;

export type MatchItem = {
  id: string;
  offerId: string;
  needId: string;
  ownKind: "offer" | "need";
  own: {
    id: string;
    title: string;
    category: { name: string; slug: string };
  };
  counterpart: {
    kind: "offer" | "need";
    id: string;
    title: string;
    description: string | null;
    category: { name: string; slug: string };
    organization: {
      id: string;
      country: string | null;
      certifications: string[];
      reputation: PublicReputationSummary;
    };
  };
  compatibilityScore: number;
  coverageScore: number;
  confidenceScore: number;
  rankingScore: number;
  /** Desempate semântico opcional (`MATCHING_SEMANTIC_ENABLED`). */
  semanticScore?: number | null;
  explanation: MatchPublicExplanation;
  contact: ProtectedContact | null;
  /** Introdução já existente para este par, se houver. */
  introduction?: MatchIntroduction | null;
};

const categoryInclude = {
  category: {
    select: {
      name: true,
      slug: true,
      attributeDefinitions: {
        select: {
          key: true,
          name: true,
          dataType: true,
          unit: true,
          isRequired: true,
        },
      },
    },
  },
} as const;

const organizationSelect = {
  select: {
    id: true,
    metadata: true,
    // Região/cidade só são usadas para o desempate interno do matching;
    // nunca fazem parte do DTO público.
    profile: { select: { region: true, city: true } },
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

  return [
    ...new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0 && item.length <= 80),
    ),
  ].slice(0, 20);
}

function publicOrganization(organization: {
  id: string;
  metadata: string | null;
}) {
  const metadata = parseMetadata(organization.metadata);

  return {
    id: organization.id,
    country: normalizeCountry(metadata.country),
    certifications: normalizeCertifications(metadata.certifications),
    reputation: EMPTY_PUBLIC_REPUTATION,
  };
}

function toPublicScore(score: MatchScore) {
  const { explanation, ...scores } = score;
  const { region: _region, ...publicExplanation } = explanation;

  // A região é usada no ranking, mas nunca sai no DTO público.
  void _region;

  return { ...scores, explanation: publicExplanation };
}

// Estado da introdução por par, para a UI não voltar a oferecer o CTA depois
// de um pedido já ter sido feito. A query é batch e filtrada pela organização
// ativa; nunca expõe contactos.
async function loadIntroductionStatuses(
  db: Db,
  organizationId: string,
  results: MatchItem[],
): Promise<Map<string, MatchIntroduction>> {
  const offerIds = [...new Set(results.map((item) => item.offerId))];
  const needIds = [...new Set(results.map((item) => item.needId))];

  const introductions = await db.introduction.findMany({
    where: {
      AND: [
        {
          OR: [
            { fromOrganizationId: organizationId },
            { toOrganizationId: organizationId },
          ],
        },
        {
          OR: [{ offerId: { in: offerIds } }, { needId: { in: needIds } }],
        },
      ],
    },
    select: {
      id: true,
      status: true,
      fromOrganizationId: true,
      offerId: true,
      needId: true,
      requesterListingId: true,
      deal: { select: { id: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  const priority: Record<MatchIntroductionStatus, number> = {
    ACCEPTED: 5,
    REQUESTED: 4,
    DECLINED: 3,
    EXPIRED: 2,
    CANCELLED: 1,
  };
  const byPair = new Map<string, MatchIntroduction>();

  for (const introduction of introductions) {
    const pairKey =
      introduction.offerId && introduction.requesterListingId
        ? `${introduction.offerId}:${introduction.requesterListingId}`
        : introduction.needId && introduction.requesterListingId
          ? `${introduction.requesterListingId}:${introduction.needId}`
          : null;

    if (!pairKey) continue;

    const candidate: MatchIntroduction = {
      id: introduction.id,
      status: introduction.status as MatchIntroductionStatus,
      direction:
        introduction.fromOrganizationId === organizationId
          ? "outgoing"
          : "incoming",
      dealId: introduction.deal?.id ?? null,
    };
    const current = byPair.get(pairKey);

    if (!current || priority[candidate.status] > priority[current.status]) {
      byPair.set(pairKey, candidate);
    }
  }

  return byPair;
}

function asAttributes(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

// Lista as publicações ativas da empresa usadas para filtrar na descoberta.
export async function listMatchFilters(args: {
  db: Db;
  organizationId: string;
}): Promise<{ offers: MatchFilterListing[]; needs: MatchFilterListing[] }> {
  const where = {
    organizationId: args.organizationId,
    status: "ACTIVE" as const,
  };

  const [offers, needs] = await Promise.all([
    args.db.offer.findMany({
      where,
      select: {
        id: true,
        title: true,
        status: true,
        category: { select: { name: true, slug: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    args.db.need.findMany({
      where,
      select: {
        id: true,
        title: true,
        status: true,
        category: { select: { name: true, slug: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return { offers, needs };
}

// Devolve um par concreto (oferta + necessidade) se ele pertencer à empresa
// ativa. Reutiliza o cálculo de `listMatches` para manter a mesma pontuação,
// ranking e estado de introdução da listagem.
export async function getMatch(args: {
  db: Db;
  organizationId: string;
  offerId: string;
  needId: string;
}): Promise<MatchItem | null> {
  const asOwnOffer = await listMatches({
    db: args.db,
    organizationId: args.organizationId,
    scope: "offer",
    offerId: args.offerId,
  });
  const fromOffer = asOwnOffer.find((item) => item.needId === args.needId);

  if (fromOffer) {
    return fromOffer;
  }

  const asOwnNeed = await listMatches({
    db: args.db,
    organizationId: args.organizationId,
    scope: "need",
    needId: args.needId,
  });

  return asOwnNeed.find((item) => item.offerId === args.offerId) ?? null;
}

// Calcula correspondências sob pedido entre as publicações ativas da empresa
// e as publicações ativas das outras empresas. Determinístico e sem efeitos
// laterais: o cálculo não persiste nem concede acesso (ver docs/08).
export async function listMatches(args: {
  db: Db;
  organizationId: string;
  scope: MatchScope;
  offerId?: string;
  needId?: string;
}): Promise<MatchItem[]> {
  const { db, organizationId, scope, offerId, needId } = args;

  // Os contactos só são devolvidos por `intro.get`/`deal.get` depois das duas
  // aceitações. As listagens de matching continuam a mostrar o par, mas com
  // `contact: null`.
  const wantsOffers =
    scope === "all" || scope === "offers" || scope === "offer";
  const wantsNeeds = scope === "all" || scope === "needs" || scope === "need";

  const ownOffers =
    wantsOffers && (scope !== "offer" || offerId)
      ? await db.offer.findMany({
          where: {
            organizationId,
            status: "ACTIVE",
            ...(scope === "offer" ? { id: offerId } : {}),
          },
          include: { ...categoryInclude, organization: organizationSelect },
        })
      : [];

  const ownNeeds =
    wantsNeeds && (scope !== "need" || needId)
      ? await db.need.findMany({
          where: {
            organizationId,
            status: "ACTIVE",
            ...(scope === "need" ? { id: needId } : {}),
          },
          include: { ...categoryInclude, organization: organizationSelect },
        })
      : [];

  if (ownOffers.length === 0 && ownNeeds.length === 0) {
    return [];
  }

  const categoryIds = [
    ...new Set(
      [...ownOffers, ...ownNeeds].map((listing) => listing.categoryId),
    ),
  ];

  const [counterpartNeeds, counterpartOffers] = await Promise.all([
    ownOffers.length > 0
      ? db.need.findMany({
          where: {
            categoryId: { in: categoryIds },
            status: "ACTIVE",
            organizationId: { not: organizationId },
          },
          include: { ...categoryInclude, organization: organizationSelect },
        })
      : [],
    ownNeeds.length > 0
      ? db.offer.findMany({
          where: {
            categoryId: { in: categoryIds },
            status: "ACTIVE",
            organizationId: { not: organizationId },
          },
          include: { ...categoryInclude, organization: organizationSelect },
        })
      : [],
  ]);

  const results: MatchItem[] = [];

  for (const offer of ownOffers) {
    const definitions = offer.category
      .attributeDefinitions as ScoringDefinition[];

    for (const need of counterpartNeeds) {
      if (need.categoryId !== offer.categoryId) continue;

      const score = scorePair(
        {
          attributes: asAttributes(offer.attributes),
          region: offer.organization.profile?.region ?? null,
          city: offer.organization.profile?.city ?? null,
        },
        {
          attributes: asAttributes(need.attributes),
          region: need.organization.profile?.region ?? null,
          city: need.organization.profile?.city ?? null,
        },
        definitions,
      );

      if (!score) continue;

      results.push({
        id: `${offer.id}:${need.id}`,
        offerId: offer.id,
        needId: need.id,
        ownKind: "offer",
        own: {
          id: offer.id,
          title: offer.title,
          category: {
            name: offer.category.name,
            slug: offer.category.slug,
          },
        },
        counterpart: {
          kind: "need",
          id: need.id,
          title: need.title,
          description: need.description,
          category: {
            name: need.category.name,
            slug: need.category.slug,
          },
          organization: publicOrganization(need.organization),
        },
        contact: null,
        ...toPublicScore(score),
      });
    }
  }

  for (const need of ownNeeds) {
    const definitions = need.category
      .attributeDefinitions as ScoringDefinition[];

    for (const offer of counterpartOffers) {
      if (offer.categoryId !== need.categoryId) continue;

      const score = scorePair(
        {
          attributes: asAttributes(offer.attributes),
          region: offer.organization.profile?.region ?? null,
          city: offer.organization.profile?.city ?? null,
        },
        {
          attributes: asAttributes(need.attributes),
          region: need.organization.profile?.region ?? null,
          city: need.organization.profile?.city ?? null,
        },
        definitions,
      );

      if (!score) continue;

      results.push({
        id: `${offer.id}:${need.id}`,
        offerId: offer.id,
        needId: need.id,
        ownKind: "need",
        own: {
          id: need.id,
          title: need.title,
          category: {
            name: need.category.name,
            slug: need.category.slug,
          },
        },
        counterpart: {
          kind: "offer",
          id: offer.id,
          title: offer.title,
          description: offer.description,
          category: {
            name: offer.category.name,
            slug: offer.category.slug,
          },
          organization: publicOrganization(offer.organization),
        },
        contact: null,
        ...toPublicScore(score),
      });
    }
  }

  // Reputação agregada das contrapartes, numa única query. A identidade
  // continua oculta; só a média pública e a contagem são anexadas.
  const reputations = await getPublicReputations(db, [
    ...new Set(results.map((item) => item.counterpart.organization.id)),
  ]);

  for (const item of results) {
    item.counterpart.organization.reputation =
      reputations.get(item.counterpart.organization.id) ??
      EMPTY_PUBLIC_REPUTATION;
  }

  const semanticEnabled = isMatchingSemanticEnabled();

  if (semanticEnabled && results.length > 1) {
    const config = getEmbeddingConfig();
    const [offerVectors, needVectors] = await Promise.all([
      loadEmbeddingVectors({
        db,
        kind: "offer",
        ids: [...new Set(results.map((item) => item.offerId))],
        model: config.model,
        dimensions: config.dimensions,
      }),
      loadEmbeddingVectors({
        db,
        kind: "need",
        ids: [...new Set(results.map((item) => item.needId))],
        model: config.model,
        dimensions: config.dimensions,
      }),
    ]);

    for (const item of results) {
      const offerVector = offerVectors.get(item.offerId);
      const needVector = needVectors.get(item.needId);

      item.semanticScore =
        offerVector && needVector
          ? cosineSimilarity(offerVector, needVector)
          : null;
    }
  }

  results.sort((a, b) => compareMatchRanking(a, b, semanticEnabled));

  if (results.length > 0) {
    const introductions = await loadIntroductionStatuses(
      db,
      organizationId,
      results,
    );

    for (const item of results) {
      item.introduction =
        introductions.get(`${item.offerId}:${item.needId}`) ?? null;
    }
  }

  return results;
}
