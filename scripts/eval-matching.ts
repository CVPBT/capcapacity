import "dotenv/config";
import { readFile, writeFile } from "node:fs/promises";
import { getPrisma } from "../src/server/db/client";
import { getEmbeddingConfig } from "../src/server/modules/embeddings";
import { loadEmbeddingVectors } from "../src/server/modules/embeddings/vectors";
import {
  type ScoringDefinition,
  scorePair,
} from "../src/server/modules/matching/score";
import {
  blendSemanticScore,
  compareMatchRanking,
  cosineSimilarity,
} from "../src/server/modules/matching/semantic";
import { parseCliArgs } from "./lib/cli";

/**
 * Harness de avaliação do sinal semântico no matching offer↔need.
 *
 * Não altera o matching em produção: exporta pares candidatos com o score
 * rule-based e o cosine dos embeddings já guardados, para rotulagem humana.
 * Com `--labels`, calcula nDCG por listagem para três sistemas:
 *
 * - `rule`: `rankingScore` atual (atributos);
 * - `semantic`: cosine puro;
 * - `blended`: score de regras com um bónus semântico limitado.
 *
 * Uso:
 *   pnpm tsx scripts/eval-matching.ts --csv matching-pairs.csv
 *   pnpm tsx scripts/eval-matching.ts --labels docs/eval/matching-labels.json
 */

const args = parseCliArgs();
const config = getEmbeddingConfig();
const db = getPrisma();

const requestedModel = args.get("model");
if (requestedModel && requestedModel !== config.model) {
  throw new Error(
    `--model=${requestedModel} não coincide com EMBEDDING_MODEL=${config.model}.`,
  );
}

const categoryFilters = args.list("category", []);
const excludeOrgPatterns = args
  .list("exclude-org", [])
  .map((pattern) => pattern.trim())
  .filter(Boolean);
const maxListings = Math.max(1, Math.trunc(args.number("max-listings", 100)));
const perListing = Math.max(1, Math.trunc(args.number("per-listing", 5)));
const maxPairs = Math.max(1, Math.trunc(args.number("max-pairs", 500)));
const k = Math.max(1, Math.trunc(args.number("k", 5)));
const semanticWeight = Math.min(
  1,
  Math.max(0, args.number("semantic-weight", 0.15)),
);
const csvPath = args.get("csv");
const labelsPath = args.get("labels");
const jsonPath = args.get("json-out");
const RELEVANT_THRESHOLD = 1;

type Definition = ScoringDefinition;

type ListingRow = {
  id: string;
  organizationId: string;
  categoryId: string;
  title: string;
  description: string | null;
  attributes: unknown;
  category: {
    name: string;
    slug: string;
    attributeDefinitions: Definition[];
  };
};

type Candidate = {
  pairId: string;
  offer: ListingRow;
  need: ListingRow;
  categoryName: string;
  ruleCompatibility: number | null;
  ruleCoverage: number | null;
  ruleRanking: number | null;
  cosine: number | null;
  blended: number;
};

type LabelsFile = {
  version?: string;
  labels: Array<{
    pairId?: string;
    offerId?: string;
    needId?: string;
    rel: number;
  }>;
};

function asAttributes(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

function pairIdFor(offerId: string, needId: string): string {
  return `${offerId}:${needId}`;
}

function categoryWhere(): Record<string, unknown> | null {
  if (categoryFilters.length === 0) {
    return null;
  }

  const conditions = categoryFilters.map((filter) => {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        filter,
      );

    return isUuid ? { id: filter } : { slug: filter };
  });

  return conditions.length === 1 ? (conditions[0] ?? null) : { OR: conditions };
}

async function loadListings(kind: "offer" | "need"): Promise<ListingRow[]> {
  const category = categoryWhere();
  const excludedOrganizations = excludeOrgPatterns.map((pattern) => ({
    organization: {
      name: { contains: pattern, mode: "insensitive" as const },
    },
  }));
  const where = {
    status: "ACTIVE" as const,
    ...(category ? { category } : {}),
    ...(excludedOrganizations.length > 0
      ? { NOT: { OR: excludedOrganizations } }
      : {}),
  };
  const select = {
    id: true,
    organizationId: true,
    categoryId: true,
    title: true,
    description: true,
    attributes: true,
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
  const orderBy = [
    { publishedAt: "desc" as const },
    { createdAt: "desc" as const },
    { id: "asc" as const },
  ];

  const rows =
    kind === "offer"
      ? await db.offer.findMany({ where, select, orderBy, take: maxListings })
      : await db.need.findMany({ where, select, orderBy, take: maxListings });

  return rows as ListingRow[];
}

function ruleScoreFor(
  offer: ListingRow,
  need: ListingRow,
): {
  compatibility: number | null;
  coverage: number | null;
  ranking: number | null;
} {
  const definitions = offer.category.attributeDefinitions;

  if (need.categoryId !== offer.categoryId) {
    return { compatibility: null, coverage: null, ranking: null };
  }

  const score = scorePair(
    { attributes: asAttributes(offer.attributes) },
    { attributes: asAttributes(need.attributes) },
    definitions,
  );

  if (!score) {
    return { compatibility: null, coverage: null, ranking: null };
  }

  return {
    compatibility: score.compatibilityScore,
    coverage: score.coverageScore,
    ranking: score.rankingScore,
  };
}

function rankBy<T extends { pairId: string }>(
  items: T[],
  score: (item: T) => number | null,
): T[] {
  return [...items].sort((left, right) => {
    const a = score(left) ?? Number.NEGATIVE_INFINITY;
    const b = score(right) ?? Number.NEGATIVE_INFINITY;

    if (a !== b) {
      return b - a;
    }

    return left.pairId.localeCompare(right.pairId);
  });
}

function takeUnion(
  ruleCandidates: Candidate[],
  semanticCandidates: Candidate[],
): Candidate[] {
  const seen = new Set<string>();
  const result: Candidate[] = [];

  for (const candidate of [...ruleCandidates, ...semanticCandidates]) {
    if (seen.has(candidate.pairId)) {
      continue;
    }

    seen.add(candidate.pairId);
    result.push(candidate);
  }

  return result;
}

/**
 * Intercala os grupos por listagem antes de cortar em `maxPairs`, para que
 * um catálogo grande não deixe as últimas offers sem candidatos avaliados.
 */
function interleave(groups: Candidate[][], limit: number): Candidate[] {
  const result: Candidate[] = [];
  let depth = 0;

  while (result.length < limit) {
    let added = false;

    for (const group of groups) {
      const candidate = group[depth];

      if (!candidate) {
        continue;
      }

      result.push(candidate);
      added = true;

      if (result.length >= limit) {
        break;
      }
    }

    if (!added) {
      break;
    }

    depth += 1;
  }

  return result;
}

function dcgAt(gains: readonly number[]): number {
  return gains.reduce(
    (sum, gain, index) => sum + gain / Math.log2(index + 2),
    0,
  );
}

function ndcgAt(
  candidates: readonly Candidate[],
  labels: Map<string, number>,
): number | null {
  const judged = candidates
    .filter((candidate) => labels.has(candidate.pairId))
    .map((candidate) => labels.get(candidate.pairId) ?? 0);
  const relevant = judged.filter((rel) => rel >= RELEVANT_THRESHOLD);

  if (relevant.length === 0) {
    return null;
  }

  const gains = candidates
    .slice(0, k)
    .map((candidate) => labels.get(candidate.pairId) ?? 0)
    .map((rel) => 2 ** rel - 1);
  const ideal = [...relevant]
    .sort((left, right) => right - left)
    .slice(0, k)
    .map((rel) => 2 ** rel - 1);
  const idealDcg = dcgAt(ideal);

  return idealDcg === 0 ? null : dcgAt(gains) / idealDcg;
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function n(value: number | null): string {
  return value === null ? "N/A" : value.toFixed(3);
}

function csvEscape(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

function readLabels(raw: unknown): Map<string, number> {
  const labels = new Map<string, number>();
  const file = raw as LabelsFile;

  if (!file || !Array.isArray(file.labels)) {
    throw new Error("Ficheiro de labels inválido: falta o array `labels`.");
  }

  for (const entry of file.labels) {
    const rel = entry.rel;

    if (!Number.isInteger(rel) || rel < 0 || rel > 3) {
      continue;
    }

    const id =
      entry.pairId ??
      (entry.offerId && entry.needId
        ? pairIdFor(entry.offerId, entry.needId)
        : null);

    if (id) {
      labels.set(id, rel);
    }
  }

  return labels;
}

async function main(): Promise<void> {
  const [offers, needs] = await Promise.all([
    loadListings("offer"),
    loadListings("need"),
  ]);

  if (offers.length === 0 || needs.length === 0) {
    throw new Error(
      "Sem listagens ACTIVE suficientes. Corre o seed ou remove o filtro --category.",
    );
  }

  const [offerVectors, needVectors] = await Promise.all([
    loadEmbeddingVectors({
      db,
      kind: "offer",
      ids: offers.map((offer) => offer.id),
      model: config.model,
      dimensions: config.dimensions,
    }),
    loadEmbeddingVectors({
      db,
      kind: "need",
      ids: needs.map((need) => need.id),
      model: config.model,
      dimensions: config.dimensions,
    }),
  ]);

  const needsByCategory = new Map<string, ListingRow[]>();

  for (const need of needs) {
    const list = needsByCategory.get(need.categoryId) ?? [];
    list.push(need);
    needsByCategory.set(need.categoryId, list);
  }

  const candidateGroups: Candidate[][] = [];

  for (const offer of offers) {
    const offerVector = offerVectors.get(offer.id);

    if (!offerVector) {
      continue;
    }

    const categoryNeeds = needsByCategory.get(offer.categoryId) ?? [];
    const pairCandidates: Candidate[] = [];

    for (const need of categoryNeeds) {
      if (need.organizationId === offer.organizationId) {
        continue;
      }

      const needVector = needVectors.get(need.id);
      const rule = ruleScoreFor(offer, need);
      const semantic =
        needVector && offerVector
          ? cosineSimilarity(offerVector, needVector)
          : null;

      pairCandidates.push({
        pairId: pairIdFor(offer.id, need.id),
        offer,
        need,
        categoryName: offer.category.name,
        ruleCompatibility: rule.compatibility,
        ruleCoverage: rule.coverage,
        ruleRanking: rule.ranking,
        cosine: semantic,
        blended: blendSemanticScore({
          ruleRanking: rule.ranking,
          cosine: semantic,
          weight: semanticWeight,
        }),
      });
    }

    const topRule = rankBy(
      pairCandidates.filter((candidate) => candidate.ruleRanking !== null),
      (candidate) => candidate.ruleRanking,
    ).slice(0, perListing);
    const topSemantic = rankBy(
      pairCandidates.filter((candidate) => candidate.cosine !== null),
      (candidate) => candidate.cosine,
    ).slice(0, perListing);

    candidateGroups.push(takeUnion(topRule, topSemantic));
  }

  const selected = interleave(candidateGroups, maxPairs);
  const available = candidateGroups.reduce(
    (sum, group) => sum + group.length,
    0,
  );
  const labels = labelsPath
    ? readLabels(JSON.parse(await readFile(labelsPath, "utf8")))
    : null;
  const labeled = labels
    ? selected.filter((candidate) => labels.has(candidate.pairId))
    : [];
  const selectedIds = new Set(selected.map((candidate) => candidate.pairId));
  const unusedLabels = labels
    ? [...labels.keys()].filter((pairId) => !selectedIds.has(pairId)).length
    : 0;
  const coverage = {
    offers: offers.length,
    needs: needs.length,
    offersWithEmbedding: offerVectors.size,
    needsWithEmbedding: needVectors.size,
    candidatesAvailable: available,
    candidates: selected.length,
    labeled: labeled.length,
    unusedLabels,
  };

  console.log("Cobertura:", JSON.stringify(coverage));

  if (selected.length < available) {
    console.warn(
      `AVISO: ${available - selected.length} pares ficaram fora por --max-pairs=${maxPairs}.`,
    );
  }

  if (unusedLabels > 0) {
    console.warn(
      `AVISO: ${unusedLabels} label(s) não correspondem a nenhum par exportado.`,
    );
  }

  if (offerVectors.size === 0 || needVectors.size === 0) {
    console.warn(
      "AVISO: não há embeddings guardados para um dos lados. Corre `scripts/embedding-worker.ts`/backfill antes de avaliar.",
    );
  }

  if (csvPath) {
    const header = [
      "pairId",
      "category",
      "offerId",
      "offerTitle",
      "offerAttributes",
      "needId",
      "needTitle",
      "needAttributes",
      "ruleRanking",
      "ruleCompatibility",
      "ruleCoverage",
      "cosine",
      "blended",
      "label",
    ].join(",");
    const lines = selected.map((candidate) =>
      [
        csvEscape(candidate.pairId),
        csvEscape(candidate.categoryName),
        csvEscape(candidate.offer.id),
        csvEscape(candidate.offer.title),
        csvEscape(JSON.stringify(candidate.offer.attributes)),
        csvEscape(candidate.need.id),
        csvEscape(candidate.need.title),
        csvEscape(JSON.stringify(candidate.need.attributes)),
        n(candidate.ruleRanking),
        n(candidate.ruleCompatibility),
        n(candidate.ruleCoverage),
        n(candidate.cosine),
        n(candidate.blended),
        labels?.get(candidate.pairId)?.toString() ?? "",
      ].join(","),
    );

    await writeFile(csvPath, `${[header, ...lines].join("\n")}\n`, "utf8");
    console.log(`\nCSV escrito em ${csvPath}`);
    console.log(
      "Preenche a coluna `label` (0 = irrelevante, 1 = parcial, 2 = relevante, 3 = ideal) e corre com --labels.",
    );
  }

  if (labels) {
    const systems = {
      rule: (candidate: Candidate) => candidate.ruleRanking,
      semantic: (candidate: Candidate) => candidate.cosine,
      blended: (candidate: Candidate) => candidate.blended,
      tiebreak: null,
    } as const;
    const report: Record<string, unknown> = {
      k,
      semanticWeight,
      coverage,
      systems: {},
    };

    function rankFor(
      name: keyof typeof systems,
      group: Candidate[],
    ): Candidate[] {
      if (name === "tiebreak") {
        return [...group].sort((left, right) =>
          compareMatchRanking(
            {
              rankingScore: left.ruleRanking ?? 0,
              compatibilityScore: left.ruleCompatibility ?? 0,
              confidenceScore: left.ruleCoverage ?? 0,
              semanticScore: left.cosine,
            },
            {
              rankingScore: right.ruleRanking ?? 0,
              compatibilityScore: right.ruleCompatibility ?? 0,
              confidenceScore: right.ruleCoverage ?? 0,
              semanticScore: right.cosine,
            },
            true,
          ),
        );
      }

      return rankBy(group, systems[name]);
    }

    for (const name of Object.keys(systems) as Array<keyof typeof systems>) {
      const offerScores: number[] = [];
      const needScores: number[] = [];

      for (const offer of offers) {
        const group = selected.filter(
          (candidate) => candidate.offer.id === offer.id,
        );
        const value = ndcgAt(rankFor(name, group), labels);

        if (value !== null) {
          offerScores.push(value);
        }
      }

      for (const need of needs) {
        const group = selected.filter(
          (candidate) => candidate.need.id === need.id,
        );
        const value = ndcgAt(rankFor(name, group), labels);

        if (value !== null) {
          needScores.push(value);
        }
      }

      (report.systems as Record<string, unknown>)[name] = {
        offers: { ndcg: mean(offerScores), n: offerScores.length },
        needs: { ndcg: mean(needScores), n: needScores.length },
      };
    }

    const systemsReport = report.systems as Record<
      string,
      { offers: { ndcg: number | null } }
    >;
    const ruleOffer = systemsReport.rule?.offers.ndcg ?? null;
    const tiebreakOffer = systemsReport.tiebreak?.offers.ndcg ?? null;
    const blendedOffer = systemsReport.blended?.offers.ndcg ?? null;

    report.uplift = {
      offers:
        ruleOffer !== null && tiebreakOffer !== null
          ? tiebreakOffer - ruleOffer
          : null,
      blended:
        ruleOffer !== null && blendedOffer !== null
          ? blendedOffer - ruleOffer
          : null,
    };

    console.log(JSON.stringify(report, null, 2));

    if (jsonPath) {
      await writeFile(jsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
      console.log(`\nRelatório escrito em ${jsonPath}`);
    }
  } else if (jsonPath) {
    await writeFile(
      jsonPath,
      `${JSON.stringify({ coverage, candidates: selected }, null, 2)}\n`,
      "utf8",
    );
    console.log(`\nCandidatos escritos em ${jsonPath}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
