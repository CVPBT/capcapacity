import "dotenv/config";
import { getPrisma } from "../src/server/db/client";

/**
 * Fabricas avaliações locais para a reputação ficar visível no market, no
 * matching e na página da empresa. Só corre fora de produção e é idempotente:
 * remove as introduções sintéticas anteriores antes de gerar as novas.
 *
 * A regra pública mantém-se: só organizações com pelo menos 3 avaliações
 * publicam média; as restantes continuam a aparecer como "Novo".
 */
const SEED_MARKER = "[seed:reputation]";
const DAY_MS = 86_400_000;
// A conta demo e a conta nova têm negócios curados no seed de demonstração.
// Não lhes aplicamos avaliações sintéticas para não poluir os 7 recebidos /
// 3 enviados nem o estado "sem contrato".
const EXCLUDED_SLUGS = ["oficina-demo", "vertice-industrial"] as const;

type Organization = {
  id: string;
  name: string;
  slug: string;
};

type Rating = {
  overall: number;
  communication: number;
  quality: number;
  timeliness: number;
  wouldRecommend: boolean | null;
  comment: string | null;
};

const COMMENTS = [
  "Comunicação clara e prazos cumpridos.",
  "Boa qualidade técnica; pequeno atraso na entrega.",
  "Equipa disponível e organizada.",
  "Correspondeu ao combinado, recomendo.",
  "Processo simples, mas a resposta inicial demorou.",
  "Trabalho consistente e bom acompanhamento.",
  "Cumpriu o âmbito e as especificações.",
  "Relação preço-qualidade muito boa.",
  "Resposta rápida e documentação em ordem.",
  "Sem incidentes relevantes durante o projeto.",
];

const OVERALL_DISTRIBUTION = [5, 5, 4, 4, 4, 3, 5, 4, 3, 5, 4, 2];

function hash(value: string): number {
  let result = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }

  return (result >>> 0) / 4294967295;
}

function clampRating(value: number): number {
  return Math.min(5, Math.max(1, value));
}

function targetReviewCount(organization: Organization): number {
  // Para a demo, todas as empresas com publicações devem ter reputação
  // publicada (mínimo 3 avaliações), mas com contagens e médias diferentes.
  return 3 + Math.floor(hash(`${organization.id}:reputation-high`) * 3);
}

function ratingFor(seed: string, perspective: string): Rating {
  const overall =
    OVERALL_DISTRIBUTION[
      Math.floor(
        hash(`${seed}:${perspective}:overall`) * OVERALL_DISTRIBUTION.length,
      )
    ] ?? 4;
  const adjust = (key: string) => {
    const value = hash(`${seed}:${perspective}:${key}`);

    if (value < 0.35) {
      return -1;
    }

    if (value < 0.75) {
      return 0;
    }

    return 1;
  };
  const hasComment = hash(`${seed}:${perspective}:comment`) < 0.55;

  return {
    overall,
    communication: clampRating(overall + adjust("communication")),
    quality: clampRating(overall + adjust("quality")),
    timeliness: clampRating(overall + adjust("timeliness")),
    wouldRecommend: overall >= 4 ? true : overall <= 2 ? false : null,
    comment: hasComment
      ? (COMMENTS[
          Math.floor(hash(`${seed}:${perspective}:text`) * COMMENTS.length)
        ] ?? null)
      : null,
  };
}

async function main() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_REMOTE_DEMO_RESET !== "yes"
  ) {
    throw new Error(
      "O seed de reputação é só para desenvolvimento local. Abortado em produção.",
    );
  }

  const db = getPrisma();
  const before = await db.opportunityFeedback.count();

  const removed = await db.introduction.deleteMany({
    where: { message: { startsWith: SEED_MARKER } },
  });

  const organizations = await db.organization.findMany({
    where: {
      slug: { notIn: [...EXCLUDED_SLUGS] },
      OR: [
        { offers: { some: { status: "ACTIVE" } } },
        { needs: { some: { status: "ACTIVE" } } },
      ],
    },
    select: { id: true, name: true, slug: true },
    orderBy: { slug: "asc" },
  });

  if (organizations.length === 0) {
    throw new Error("Não há organizações com publicações ativas para avaliar.");
  }

  const [offerRows, needRows] = await Promise.all([
    db.offer.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, organizationId: true },
      orderBy: { id: "asc" },
    }),
    db.need.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, organizationId: true },
      orderBy: { id: "asc" },
    }),
  ]);
  const listingsByOrganization = new Map<
    string,
    { offers: string[]; needs: string[] }
  >();

  for (const offer of offerRows) {
    const entry = listingsByOrganization.get(offer.organizationId) ?? {
      offers: [],
      needs: [],
    };
    entry.offers.push(offer.id);
    listingsByOrganization.set(offer.organizationId, entry);
  }

  for (const need of needRows) {
    const entry = listingsByOrganization.get(need.organizationId) ?? {
      offers: [],
      needs: [],
    };
    entry.needs.push(need.id);
    listingsByOrganization.set(need.organizationId, entry);
  }

  const requestedBy =
    (await db.user.findFirst({
      where: { email: "demo@capcapacity.pt" },
      select: { id: true },
    })) ??
    (await db.user.findFirst({
      select: { id: true },
      orderBy: { createdAt: "asc" },
    }));

  if (!requestedBy) {
    throw new Error(
      "Não há utilizadores para associar às introduções sintéticas.",
    );
  }

  const reviewers = organizations.filter(
    (organization) => targetReviewCount(organization) >= 3,
  );

  if (reviewers.length < 8) {
    throw new Error(
      "Poucas organizações com reputação alta para gerar avaliações cruzadas.",
    );
  }

  const usedPairs = new Set<string>();
  const now = Date.now();
  let introductions = 0;
  let feedbacks = 0;

  for (const [index, subject] of organizations.entries()) {
    const target = targetReviewCount(subject);

    if (target === 0) {
      continue;
    }

    const start = Math.floor(
      hash(`${subject.id}:reputation-start`) * reviewers.length,
    );
    const chosen: Organization[] = [];

    for (let offset = 0; offset < reviewers.length; offset += 1) {
      if (chosen.length >= target) {
        break;
      }

      const reviewer = reviewers[(start + offset) % reviewers.length];

      if (!reviewer || reviewer.id === subject.id) {
        continue;
      }

      const pairKey = [subject.id, reviewer.id].sort().join(":");

      if (usedPairs.has(pairKey)) {
        continue;
      }

      usedPairs.add(pairKey);
      chosen.push(reviewer);
    }

    for (const reviewer of chosen) {
      const pairSeed = [subject.id, reviewer.id].sort().join(":");
      const daysAgo = 10 + Math.floor(hash(`${pairSeed}:days`) * 150);
      const introAt = new Date(now - daysAgo * DAY_MS);
      const revealedAt = new Date(introAt.getTime() + DAY_MS);
      const feedbackAt = new Date(
        revealedAt.getTime() +
          (2 + Math.floor(hash(`${pairSeed}:feedback-day`) * 5)) * DAY_MS,
      );
      const listings = listingsByOrganization.get(subject.id);
      const useOffer =
        Boolean(listings?.offers.length) &&
        (!listings?.needs.length || hash(`${subject.id}:listing-kind`) < 0.5);
      const offerId = useOffer
        ? listings?.offers[
            Math.floor(
              hash(`${pairSeed}:offer`) * (listings?.offers.length ?? 1),
            )
          ]
        : null;
      const needId =
        !useOffer && listings?.needs.length
          ? listings.needs[
              Math.floor(hash(`${pairSeed}:need`) * listings.needs.length)
            ]
          : null;

      if (!offerId && !needId) {
        continue;
      }

      const introduction = await db.introduction.create({
        data: {
          offerId,
          needId,
          fromOrganizationId: reviewer.id,
          toOrganizationId: subject.id,
          requestedByUserId: requestedBy.id,
          message: `${SEED_MARKER} avaliação sintética para demonstração local.`,
          status: "ACCEPTED",
          fromTermsAcceptedAt: revealedAt,
          toTermsAcceptedAt: revealedAt,
          termsAcknowledgedAt: revealedAt,
          contactRevealedAt: revealedAt,
          expiresAt: new Date(now + 30 * DAY_MS),
          createdAt: introAt,
          updatedAt: feedbackAt,
        },
        select: { id: true },
      });

      const subjectRating = ratingFor(pairSeed, "subject");
      const reviewerRating = ratingFor(pairSeed, "reviewer");

      await db.opportunityFeedback.createMany({
        data: [
          {
            introductionId: introduction.id,
            authorOrganizationId: reviewer.id,
            subjectOrganizationId: subject.id,
            ...subjectRating,
            createdAt: feedbackAt,
            updatedAt: feedbackAt,
          },
          {
            introductionId: introduction.id,
            authorOrganizationId: subject.id,
            subjectOrganizationId: reviewer.id,
            ...reviewerRating,
            createdAt: feedbackAt,
            updatedAt: feedbackAt,
          },
        ],
      });

      introductions += 1;
      feedbacks += 2;
    }

    if ((index + 1) % 25 === 0) {
      console.log(
        `  ${index + 1}/${organizations.length} organizações processadas…`,
      );
    }
  }

  const grouped = await db.opportunityFeedback.groupBy({
    by: ["subjectOrganizationId"],
    _count: { _all: true },
    _avg: { overall: true },
  });
  const published = grouped.filter((row) => row._count._all >= 3).length;
  const below = grouped.filter((row) => row._count._all < 3).length;
  const byId = new Map(
    organizations.map((organization) => [organization.id, organization]),
  );
  const top = grouped
    .sort((first, second) => second._count._all - first._count._all)
    .slice(0, 8)
    .map((row) => {
      const organization = byId.get(row.subjectOrganizationId);
      const average = row._avg.overall
        ? Math.round(row._avg.overall * 10) / 10
        : null;

      return `${organization?.name ?? row.subjectOrganizationId} (${row._count._all} avaliações, média ${average ?? "—"})`;
    });

  console.log("");
  console.log(`Feedback antes: ${before}`);
  console.log(`Introduções sintéticas removidas: ${removed.count}`);
  console.log(`Organizações avaliadas: ${organizations.length}`);
  console.log(`Introduções criadas: ${introductions}`);
  console.log(`Avaliações criadas: ${feedbacks}`);
  console.log(`Organizações com reputação publicada: ${published}`);
  console.log(`Organizações abaixo do limite: ${below}`);
  console.log("Top reputações:");
  for (const line of top) {
    console.log(`  - ${line}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    const db = getPrisma();
    await db.$disconnect();
  });
