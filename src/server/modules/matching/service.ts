import type { PrismaClient } from "@/generated/prisma/client";
import {
  hasProtectedContact,
  type ProtectedContact,
  parseProtectedContact,
} from "@/server/modules/contacts/parse";
import { isManagedDealsEnabled } from "@/server/modules/deals/config";
import { getEmbeddingConfig } from "@/server/modules/embeddings/config";
import { loadEmbeddingVectors } from "@/server/modules/embeddings/vectors";
import { isMatchingSemanticEnabled } from "./config";
import {
  type MatchExplanation,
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
  | "EXPIRED";

export type MatchIntroduction = {
  id: string;
  status: MatchIntroductionStatus;
  direction: "outgoing" | "incoming";
  dealId: string | null;
};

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
      name: string;
      slug: string;
      location: string | null;
    };
  };
  compatibilityScore: number;
  coverageScore: number;
  confidenceScore: number;
  rankingScore: number;
  /** Desempate semântico opcional (`MATCHING_SEMANTIC_ENABLED`). */
  semanticScore?: number | null;
  explanation: MatchExplanation;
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
    name: true,
    slug: true,
    metadata: true,
    profile: { select: { location: true } },
  },
} as const;

function publicOrganization(organization: {
  id: string;
  name: string;
  slug: string;
  profile: { location: string | null } | null;
}) {
  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    location: organization.profile?.location ?? null,
  };
}

function counterpartContact(metadata: string | null): ProtectedContact | null {
  const contact = parseProtectedContact(metadata);
  return hasProtectedContact(contact) ? contact : null;
}

// O gate de contactos é sticky por par: uma vez criada uma introdução, o par
// deixa de expor contacto no matching mesmo que a flag seja desligada. Sem
// `requesterListingId` (registos legacy), fecha-se por listagem alvo.
async function loadContactGatedPairs(
  db: Db,
  results: MatchItem[],
): Promise<{ exactPairs: Set<string>; legacyTargets: Set<string> }> {
  const offerIds = [...new Set(results.map((item) => item.offerId))];
  const needIds = [...new Set(results.map((item) => item.needId))];

  const introductions = await db.introduction.findMany({
    where: {
      OR: [{ offerId: { in: offerIds } }, { needId: { in: needIds } }],
    },
    select: { offerId: true, needId: true, requesterListingId: true },
  });

  const exactPairs = new Set<string>();
  const legacyTargets = new Set<string>();

  for (const introduction of introductions) {
    if (!introduction.requesterListingId) {
      const targetId = introduction.offerId ?? introduction.needId;
      if (targetId) legacyTargets.add(targetId);
      continue;
    }

    if (introduction.offerId) {
      exactPairs.add(
        `${introduction.offerId}:${introduction.requesterListingId}`,
      );
    }

    if (introduction.needId) {
      exactPairs.add(
        `${introduction.requesterListingId}:${introduction.needId}`,
      );
    }
  }

  return { exactPairs, legacyTargets };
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
    ACCEPTED: 4,
    REQUESTED: 3,
    DECLINED: 2,
    EXPIRED: 1,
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

  // Com os deals geridos ligados, os contactos só são devolvidos por
  // `intro.get`/`deal.get` depois das duas aceitações. As listagens de
  // matching continuam a mostrar o par, mas com `contact: null`.
  const exposeContacts = !isManagedDealsEnabled();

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
        { attributes: asAttributes(offer.attributes) },
        { attributes: asAttributes(need.attributes) },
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
        contact: exposeContacts
          ? counterpartContact(need.organization.metadata)
          : null,
        ...score,
      });
    }
  }

  for (const need of ownNeeds) {
    const definitions = need.category
      .attributeDefinitions as ScoringDefinition[];

    for (const offer of counterpartOffers) {
      if (offer.categoryId !== need.categoryId) continue;

      const score = scorePair(
        { attributes: asAttributes(offer.attributes) },
        { attributes: asAttributes(need.attributes) },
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
        contact: exposeContacts
          ? counterpartContact(offer.organization.metadata)
          : null,
        ...score,
      });
    }
  }

  // Mesmo com a flag desligada, pares com qualquer introdução (pendente,
  // aceite, recusada ou expirada) não voltam a expor contacto.
  if (exposeContacts && results.length > 0) {
    const { exactPairs, legacyTargets } = await loadContactGatedPairs(
      db,
      results,
    );

    for (const item of results) {
      if (
        exactPairs.has(`${item.offerId}:${item.needId}`) ||
        legacyTargets.has(item.offerId) ||
        legacyTargets.has(item.needId)
      ) {
        item.contact = null;
      }
    }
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
