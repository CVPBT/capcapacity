import "dotenv/config";
import { getPrisma } from "../../src/server/db/client";
import { MANAGED_DEALS_TERMS_VERSION } from "../../src/server/modules/deals/terms";
import {
  type ScoringDefinition,
  scorePair,
} from "../../src/server/modules/matching/score";

const PUBLICATION_THRESHOLD = 3;

function metadataCountry(value: string | null): string | null {
  try {
    const parsed: unknown = JSON.parse(value ?? "{}");

    if (
      parsed &&
      typeof parsed === "object" &&
      "country" in parsed &&
      typeof (parsed as { country?: unknown }).country === "string"
    ) {
      return (parsed as { country: string }).country.trim().toUpperCase();
    }
  } catch {
    return null;
  }

  return null;
}

async function main() {
  const db = getPrisma();

  const demo = await db.organization.findUnique({
    where: { slug: "oficina-demo" },
    select: { id: true, name: true, slug: true },
  });

  if (!demo) {
    throw new Error("Organização demo não encontrada.");
  }

  const primaryNeed = await db.need.findFirst({
    where: {
      organizationId: demo.id,
      title: { startsWith: "Torneamento CNC de casquilhos" },
    },
    include: {
      category: {
        select: {
          id: true,
          name: true,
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
    },
  });

  if (!primaryNeed) {
    throw new Error("Necessidade principal da demo não encontrada.");
  }

  const counterpartOffers = await db.offer.findMany({
    where: {
      status: "ACTIVE",
      categoryId: primaryNeed.category.id,
      organizationId: { not: demo.id },
    },
    include: {
      organization: {
        select: {
          id: true,
          name: true,
          profile: { select: { region: true, city: true } },
          contracts: { select: { termsVersion: true } },
        },
      },
    },
  });

  const definitions = primaryNeed.category
    .attributeDefinitions as ScoringDefinition[];
  const scored = counterpartOffers
    .map((offer) => {
      const score = scorePair(
        {
          attributes: offer.attributes,
          region: offer.organization.profile?.region ?? null,
          city: offer.organization.profile?.city ?? null,
        },
        {
          attributes: primaryNeed.attributes,
          region: null,
          city: null,
        },
        definitions,
      );

      return score
        ? {
            offer: offer.title,
            company: offer.organization.name,
            compatibility: score.compatibilityScore,
            ranking: score.rankingScore,
          }
        : null;
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .sort((first, second) => second.compatibility - first.compatibility);

  const [
    inbox,
    outbox,
    pendingInbox,
    pendingOutbox,
    contractRows,
    totalOrgs,
    demoFeedback,
    acceptedDemoIntros,
    demoDeals,
  ] = await Promise.all([
    db.introduction.count({ where: { toOrganizationId: demo.id } }),
    db.introduction.count({ where: { fromOrganizationId: demo.id } }),
    db.introduction.count({
      where: { toOrganizationId: demo.id, status: "REQUESTED" },
    }),
    db.introduction.count({
      where: { fromOrganizationId: demo.id, status: "REQUESTED" },
    }),
    db.organizationContract.findMany({
      select: { organizationId: true, termsVersion: true },
    }),
    db.organization.count(),
    db.opportunityFeedback.aggregate({
      where: { subjectOrganizationId: demo.id },
      _avg: { overall: true },
      _count: { _all: true },
    }),
    db.introduction.count({
      where: {
        status: "ACCEPTED",
        OR: [{ fromOrganizationId: demo.id }, { toOrganizationId: demo.id }],
      },
    }),
    db.deal.count({
      where: {
        OR: [
          { buyerOrganizationId: demo.id },
          { supplierOrganizationId: demo.id },
        ],
      },
    }),
  ]);

  const contracts = contractRows.length;
  const invalidTerms = contractRows.filter(
    (row) => row.termsVersion !== MANAGED_DEALS_TERMS_VERSION,
  ).length;
  const receivedOrganizations = await db.organization.findMany({
    where: {
      introductionsTo: { some: { toOrganizationId: demo.id } },
    },
    select: {
      name: true,
      contracts: { select: { termsVersion: true } },
    },
  });
  const matchingOrganizations = [
    ...new Map(
      counterpartOffers.map((offer) => [
        offer.organization.id,
        offer.organization,
      ]),
    ).values(),
  ];
  const missingReceivedContract = receivedOrganizations.filter(
    (org) =>
      !org.contracts.some(
        (contract) => contract.termsVersion === MANAGED_DEALS_TERMS_VERSION,
      ),
  );
  const missingMatchingContract = matchingOrganizations.filter(
    (org) =>
      !org.contracts.some(
        (contract) => contract.termsVersion === MANAGED_DEALS_TERMS_VERSION,
      ),
  );

  const reputationRows = await db.opportunityFeedback.groupBy({
    by: ["subjectOrganizationId"],
    _count: { _all: true },
    _avg: { overall: true },
  });
  const reputationById = new Map(
    reputationRows.map((row) => [
      row.subjectOrganizationId,
      { count: row._count._all, average: row._avg.overall },
    ]),
  );

  const orgsWithListings = await db.organization.findMany({
    where: {
      OR: [
        { offers: { some: { status: "ACTIVE" } } },
        { needs: { some: { status: "ACTIVE" } } },
      ],
    },
    select: { id: true, name: true, slug: true },
    orderBy: { name: "asc" },
  });

  const missingReputation = orgsWithListings.filter((org) => {
    const reputation = reputationById.get(org.id);
    return !reputation || reputation.count < PUBLICATION_THRESHOLD;
  });

  const allOrganizations = await db.organization.findMany({
    select: { name: true, slug: true, metadata: true },
  });
  const missingCountry = allOrganizations.filter(
    (org) => metadataCountry(org.metadata) !== "PT",
  );

  const admin = await db.user.findUnique({
    where: { email: "admin@capcapacity.tech" },
    select: { id: true, email: true },
  });
  const credentialUsers = await db.user.count({
    where: { accounts: { some: { providerId: "credential" } } },
  });
  const [activeDemoNeeds, activeDemoOffers, demoMembership] = await Promise.all(
    [
      db.need.count({ where: { organizationId: demo.id, status: "ACTIVE" } }),
      db.offer.count({ where: { organizationId: demo.id, status: "ACTIVE" } }),
      db.member.findFirst({
        where: {
          organizationId: demo.id,
          user: { email: "demo@capcapacity.pt" },
        },
        select: { role: true },
      }),
    ],
  );

  console.log("");
  console.log("=== VERIFICAÇÃO DEMO ===");
  console.log(`Organizações: ${totalOrgs}`);
  console.log(`Empresas sem país: ${missingCountry.length}`);
  console.log(`Contratos: ${contracts} (esperado: ${totalOrgs})`);
  console.log(`Contratos com termos fora da versão atual: ${invalidTerms}`);
  console.log(
    `Empresas nos recebidos sem contrato: ${missingReceivedContract.length}`,
  );
  console.log(
    `Empresas no matching sem contrato: ${missingMatchingContract.length}`,
  );
  console.log(`Contas com login: ${credentialUsers} (esperado: 2)`);
  console.log(
    `Publicações ativas da demo: ${activeDemoNeeds} necessidade(s), ${activeDemoOffers} oferta(s)`,
  );
  console.log(`Role da conta demo: ${demoMembership?.role ?? "em falta"}`);
  console.log(`Admin: ${admin ? admin.email : "em falta"}`);
  console.log(
    `Recebidos da demo: ${inbox} (${pendingInbox} pendentes; esperado 3)`,
  );
  console.log(
    `Enviados da demo: ${outbox} (${pendingOutbox} pendentes; esperado 0)`,
  );
  console.log(`Em contacto: ${acceptedDemoIntros} (esperado 0)`);
  console.log(`Deals da demo: ${demoDeals} (esperado 0)`);
  console.log(
    `Reputação da demo: ${demoFeedback._count._all} avaliações, média ${
      demoFeedback._avg.overall
        ? Math.round(demoFeedback._avg.overall * 10) / 10
        : "—"
    }`,
  );
  console.log(
    `Empresas com publicações sem reputação publicada: ${missingReputation.length}`,
  );

  if (missingReputation.length > 0) {
    for (const org of missingReputation.slice(0, 10)) {
      const reputation = reputationById.get(org.id);
      console.log(
        `  - ${org.name} (${org.slug}): ${reputation?.count ?? 0} avaliações`,
      );
    }
  }

  console.log("");
  console.log("Matches da necessidade principal:");
  for (const item of scored.slice(0, 10)) {
    console.log(
      `  ${(item.compatibility * 100).toFixed(1)}% — ${item.company} — ${item.offer}`,
    );
  }

  const problems: string[] = [];

  if (missingCountry.length > 0) {
    problems.push(`${missingCountry.length} empresas sem país`);
  }
  if (inbox !== 3) problems.push(`recebidos=${inbox}, esperado 3`);
  if (outbox !== 0) problems.push(`enviados=${outbox}, esperado 0`);
  if (pendingInbox !== 3) {
    problems.push(`recebidos pendentes=${pendingInbox}, esperado 3`);
  }
  if (pendingOutbox !== 0) {
    problems.push(`enviados pendentes=${pendingOutbox}, esperado 0`);
  }
  if (acceptedDemoIntros !== 0) {
    problems.push(`em contacto=${acceptedDemoIntros}, esperado 0`);
  }
  if (demoDeals !== 0) {
    problems.push(`deals da demo=${demoDeals}, esperado 0`);
  }
  if (contracts !== totalOrgs) {
    problems.push(`contratos=${contracts}, esperado ${totalOrgs}`);
  }
  if (invalidTerms > 0) {
    problems.push(`${invalidTerms} contratos fora da versão atual`);
  }
  if (missingReceivedContract.length > 0) {
    problems.push(
      `${missingReceivedContract.length} empresas nos recebidos sem contrato`,
    );
  }
  if (missingMatchingContract.length > 0) {
    problems.push(
      `${missingMatchingContract.length} empresas no matching sem contrato`,
    );
  }
  if (credentialUsers !== 2) {
    problems.push(`contas com login=${credentialUsers}, esperado 2`);
  }
  if (activeDemoNeeds !== 1) {
    problems.push(`necessidades ativas=${activeDemoNeeds}, esperado 1`);
  }
  if (activeDemoOffers !== 1) {
    problems.push(`ofertas ativas=${activeDemoOffers}, esperado 1`);
  }
  if (demoMembership?.role !== "owner") {
    problems.push(`role da conta demo=${demoMembership?.role ?? "em falta"}`);
  }
  if (!admin) problems.push("conta admin em falta");
  if (demoFeedback._count._all < PUBLICATION_THRESHOLD) {
    problems.push("demo sem reputação publicada");
  }
  if (missingReputation.length > 0) {
    problems.push(
      `${missingReputation.length} empresas sem reputação publicada`,
    );
  }
  if (scored.length < 5) {
    problems.push(`apenas ${scored.length} matches na necessidade principal`);
  }

  console.log("");
  if (problems.length > 0) {
    console.log("Problemas:");
    for (const problem of problems) {
      console.log(`  - ${problem}`);
    }
    process.exitCode = 1;
    return;
  }

  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.BETTER_AUTH_URL ??
    "http://localhost:3000"
  ).replace(/\/+$/, "");

  console.log("Tudo verificado. Logins:");
  console.log(
    `  Link dos 5 matches: ${appUrl}/pt/matches?need=${primaryNeed.id}`,
  );
  console.log("  demo@capcapacity.pt / demo12345 (Oficina Demo)");
  console.log("  admin@capcapacity.tech / demo12345 (admin)");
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
