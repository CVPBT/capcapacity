import "dotenv/config";
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { Prisma, PrismaClient } from "../../src/generated/prisma/client";
import { getPrisma } from "../../src/server/db/client";
import { MANAGED_DEALS_TERMS_VERSION } from "../../src/server/modules/deals/terms";

/**
 * Camada de demonstração por cima do `seed-mockups`.
 *
 * O `seed-mockups` cria empresas, market, publicações e as contas base. Este
 * script acrescenta o que falta para a demo: contratos, equipa, reputação
 * curada, 5 matches com scores diferentes, 7 negócios recebidos, 3 enviados,
 * deals, feedback e a conta de admin.
 *
 * Só deve correr depois do reset local e dos seeds base.
 */

const DAY_MS = 86_400_000;
const now = Date.now();
const daysAgo = (days: number) => new Date(now - days * DAY_MS);
const daysFromNow = (days: number) => new Date(now + days * DAY_MS);

type Db = PrismaClient;
type IntroStatus =
  | "REQUESTED"
  | "ACCEPTED"
  | "DECLINED"
  | "EXPIRED"
  | "CANCELLED";
type DealStatus =
  | "DRAFT"
  | "TERMS_ACCEPTED"
  | "IN_PROGRESS"
  | "DELIVERED"
  | "ACCEPTED"
  | "COMPLETED"
  | "CANCELLED"
  | "DISPUTED";
type MilestoneStatus =
  | "PENDING"
  | "FUNDED"
  | "SUBMITTED"
  | "ACCEPTED"
  | "RELEASED"
  | "DISPUTED";

type Org = { id: string; name: string; slug: string };

const FEEDBACK_COMMENTS = [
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

function clampRating(value: number): number {
  return Math.min(5, Math.max(1, value));
}

function feedbackComment(index: number): string {
  return (
    FEEDBACK_COMMENTS[index % FEEDBACK_COMMENTS.length] ?? "Sem comentário."
  );
}

function requireIntro(
  intros: Map<string, { id: string }>,
  key: string,
): { id: string } {
  const intro = intros.get(key);

  if (!intro) {
    throw new Error(`Introdução ${key} não encontrada.`);
  }

  return intro;
}

async function ensureOwner(
  db: Db,
  org: Org,
): Promise<{ id: string; name: string }> {
  const owner = await db.member.findFirst({
    where: { organizationId: org.id, role: "owner" },
    include: { user: { select: { id: true, name: true } } },
  });

  if (owner) {
    return owner.user;
  }

  const email = `owner+${org.slug}@demo.capcapacity.pt`;
  const user = await db.user.upsert({
    where: { email },
    update: { name: `Gestor ${org.name}`, emailVerified: true, locale: "pt" },
    create: {
      id: randomUUID(),
      name: `Gestor ${org.name}`,
      email,
      emailVerified: true,
      locale: "pt",
    },
  });

  const membership = await db.member.findFirst({
    where: { organizationId: org.id, userId: user.id },
  });

  if (!membership) {
    await db.member.create({
      data: {
        id: randomUUID(),
        organizationId: org.id,
        userId: user.id,
        role: "owner",
      },
    });
  }

  return user;
}

async function createOffer(
  db: Db,
  args: {
    organizationId: string;
    categoryId: string;
    title: string;
    description: string;
    attributes: Record<string, unknown>;
    ageDays: number;
    status?: "DRAFT" | "ACTIVE" | "PAUSED";
  },
): Promise<{ id: string }> {
  const status = args.status ?? "ACTIVE";

  return db.offer.create({
    data: {
      id: randomUUID(),
      organizationId: args.organizationId,
      categoryId: args.categoryId,
      title: args.title,
      description: args.description,
      attributes: args.attributes as Prisma.InputJsonValue,
      status,
      createdAt: daysAgo(args.ageDays),
      publishedAt: status === "ACTIVE" ? daysAgo(args.ageDays) : null,
    },
    select: { id: true },
  });
}

async function createNeed(
  db: Db,
  args: {
    organizationId: string;
    categoryId: string;
    title: string;
    description: string;
    attributes: Record<string, unknown>;
    ageDays: number;
    status?: "DRAFT" | "ACTIVE" | "PAUSED";
  },
): Promise<{ id: string }> {
  const status = args.status ?? "ACTIVE";

  return db.need.create({
    data: {
      id: randomUUID(),
      organizationId: args.organizationId,
      categoryId: args.categoryId,
      title: args.title,
      description: args.description,
      attributes: args.attributes as Prisma.InputJsonValue,
      status,
      createdAt: daysAgo(args.ageDays),
      publishedAt: status === "ACTIVE" ? daysAgo(args.ageDays) : null,
    },
    select: { id: true },
  });
}

async function createIntroduction(
  db: Db,
  args: {
    key: string;
    offerId?: string | null;
    needId?: string | null;
    fromOrg: Org;
    toOrg: Org;
    requestedByUserId: string;
    requesterListingId: string;
    status: IntroStatus;
    message: string;
    ageDays: number;
    expiresInDays?: number;
    acceptedAgeDays?: number;
  },
): Promise<{ id: string }> {
  const active = args.status === "REQUESTED" || args.status === "ACCEPTED";
  const acceptedAt =
    args.acceptedAgeDays !== undefined ? daysAgo(args.acceptedAgeDays) : null;

  return db.introduction.create({
    data: {
      id: randomUUID(),
      offerId: args.offerId ?? null,
      needId: args.needId ?? null,
      requesterListingId: args.requesterListingId,
      fromOrganizationId: args.fromOrg.id,
      toOrganizationId: args.toOrg.id,
      requestedByUserId: args.requestedByUserId,
      message: args.message,
      status: args.status,
      activeKey: active ? `demo:${args.key}` : null,
      expiresAt:
        args.status === "EXPIRED"
          ? daysAgo(2)
          : daysFromNow(args.expiresInDays ?? 30),
      fromTermsAcceptedAt: acceptedAt,
      toTermsAcceptedAt: acceptedAt,
      fromTermsVersion: acceptedAt ? MANAGED_DEALS_TERMS_VERSION : null,
      toTermsVersion: acceptedAt ? MANAGED_DEALS_TERMS_VERSION : null,
      termsAcknowledgedAt: acceptedAt,
      termsAcknowledgedByUserId: acceptedAt ? args.requestedByUserId : null,
      contactRevealedAt: acceptedAt,
      createdAt: daysAgo(args.ageDays),
      updatedAt: acceptedAt ?? daysAgo(args.ageDays),
    },
    select: { id: true },
  });
}

async function createDeal(
  db: Db,
  args: {
    introductionId: string;
    buyerOrganizationId: string;
    supplierOrganizationId: string;
    title: string;
    scope: string;
    amount: number;
    status: DealStatus;
    ageDays: number;
    termsAcceptedAgeDays?: number;
    acceptedAgeDays?: number;
    completedAgeDays?: number;
  },
): Promise<{ id: string }> {
  const commissionRate = 0.05;
  const commissionAmount = Number((args.amount * commissionRate).toFixed(2));
  const termsAcceptedAt =
    args.termsAcceptedAgeDays !== undefined
      ? daysAgo(args.termsAcceptedAgeDays)
      : null;
  const acceptedAt =
    args.acceptedAgeDays !== undefined ? daysAgo(args.acceptedAgeDays) : null;
  const completedAt =
    args.completedAgeDays !== undefined ? daysAgo(args.completedAgeDays) : null;

  return db.deal.create({
    data: {
      id: randomUUID(),
      introductionId: args.introductionId,
      buyerOrganizationId: args.buyerOrganizationId,
      supplierOrganizationId: args.supplierOrganizationId,
      title: args.title,
      scope: args.scope,
      amount: args.amount,
      commissionRate,
      commissionAmount,
      status: args.status,
      termsVersion: termsAcceptedAt ? MANAGED_DEALS_TERMS_VERSION : null,
      buyerTermsAcceptedAt: termsAcceptedAt,
      supplierTermsAcceptedAt: termsAcceptedAt,
      termsAcceptedAt,
      acceptedAt,
      completedAt,
      createdAt: daysAgo(args.ageDays),
      updatedAt:
        completedAt ?? acceptedAt ?? termsAcceptedAt ?? daysAgo(args.ageDays),
    },
    select: { id: true },
  });
}

async function createDealEvents(
  db: Db,
  dealId: string,
  actorUserId: string,
  actorOrganizationId: string,
  events: Array<{
    type:
      | "DEAL_CREATED"
      | "TERMS_ACCEPTED"
      | "CONTACT_REVEALED"
      | "DEAL_STATUS_CHANGED"
      | "REVIEW_CREATED";
    ageDays: number;
    payload?: Record<string, unknown>;
  }>,
): Promise<void> {
  for (const event of events) {
    await db.dealEvent.create({
      data: {
        id: randomUUID(),
        dealId,
        type: event.type,
        actorUserId,
        actorOrganizationId,
        payload: (event.payload ?? {}) as Prisma.InputJsonValue,
        createdAt: daysAgo(event.ageDays),
      },
    });
  }
}

async function createMilestone(
  db: Db,
  dealId: string,
  args: {
    title: string;
    amount: number;
    status: MilestoneStatus;
    sortOrder: number;
    dueInDays?: number;
  },
): Promise<void> {
  await db.milestone.create({
    data: {
      id: randomUUID(),
      dealId,
      title: args.title,
      amount: args.amount,
      status: args.status,
      sortOrder: args.sortOrder,
      dueDate:
        args.dueInDays !== undefined
          ? new Date(now + args.dueInDays * DAY_MS)
          : null,
    },
  });
}

async function createReview(
  db: Db,
  args: {
    dealId: string;
    authorOrganizationId: string;
    subjectOrganizationId: string;
    role: "BUYER" | "SUPPLIER";
    rating: number;
    comment: string;
    ageDays: number;
  },
): Promise<void> {
  await db.review.create({
    data: {
      id: randomUUID(),
      dealId: args.dealId,
      authorOrganizationId: args.authorOrganizationId,
      subjectOrganizationId: args.subjectOrganizationId,
      role: args.role,
      rating: args.rating,
      comment: args.comment,
      publishedAt: daysAgo(args.ageDays),
      createdAt: daysAgo(args.ageDays),
      updatedAt: daysAgo(args.ageDays),
    },
  });
}

async function createFeedback(
  db: Db,
  args: {
    introductionId: string;
    authorOrganizationId: string;
    subjectOrganizationId: string;
    overall: number;
    ageDays: number;
    comment: string;
  },
): Promise<void> {
  const overall = clampRating(args.overall);

  await db.opportunityFeedback.create({
    data: {
      id: randomUUID(),
      introductionId: args.introductionId,
      authorOrganizationId: args.authorOrganizationId,
      subjectOrganizationId: args.subjectOrganizationId,
      overall,
      communication: clampRating(overall + (args.ageDays % 2 === 0 ? 0 : -1)),
      quality: clampRating(overall),
      timeliness: clampRating(overall + (args.ageDays % 3 === 0 ? -1 : 0)),
      wouldRecommend: overall >= 4,
      comment: args.comment,
      createdAt: daysAgo(args.ageDays),
      updatedAt: daysAgo(args.ageDays),
    },
  });
}

async function main() {
  const db = getPrisma();

  const organizations = await db.organization.findMany({
    select: { id: true, name: true, slug: true },
    orderBy: { createdAt: "asc" },
  });
  const orgBySlug = new Map(organizations.map((org) => [org.slug, org]));

  const requireOrg = (slug: string): Org => {
    const org = orgBySlug.get(slug);

    if (!org) {
      throw new Error(`Empresa ${slug} não encontrada no seed base.`);
    }

    return org;
  };

  const demo = orgBySlug.get("oficina-demo");
  const metalurgica = orgBySlug.get("metalurgica-do-ave");

  if (!demo || !metalurgica) {
    throw new Error(
      "Empresas base não encontradas. Corre o seed-mockups primeiro.",
    );
  }

  const categories = await db.category.findMany({
    select: { id: true, slug: true },
  });
  const categoryBySlug = new Map(
    categories.map((category) => [category.slug, category.id]),
  );

  const cncCategoryId = categoryBySlug.get("producao-cnc");
  const storageCategoryId = categoryBySlug.get("armazenagem");
  const equipmentCategoryId = categoryBySlug.get("equipamento");

  if (!cncCategoryId || !storageCategoryId || !equipmentCategoryId) {
    throw new Error("Catálogo base incompleto. Corre o seed base primeiro.");
  }

  console.log("A criar owners e contratos…");
  const ownerBySlug = new Map<string, { id: string; name: string }>();

  const requireOwner = (slug: string): { id: string; name: string } => {
    const owner = ownerBySlug.get(slug);

    if (!owner) {
      throw new Error(`Owner de ${slug} não encontrado.`);
    }

    return owner;
  };

  for (const org of organizations) {
    const owner = await ensureOwner(db, org);
    ownerBySlug.set(org.slug, owner);

    if (org.slug === "vertice-industrial") {
      continue;
    }

    await db.organizationContract.upsert({
      where: {
        organizationId_termsVersion: {
          organizationId: org.id,
          termsVersion: MANAGED_DEALS_TERMS_VERSION,
        },
      },
      update: {},
      create: {
        organizationId: org.id,
        termsVersion: MANAGED_DEALS_TERMS_VERSION,
        acceptedAt: daysAgo(20 + organizations.indexOf(org) * 2),
        acceptedByUserId: owner.id,
      },
    });
  }

  // A conta demo tem de ser sempre owner da Oficina Demo.
  await db.member.updateMany({
    where: {
      organizationId: demo.id,
      userId: requireOwner("oficina-demo").id,
    },
    data: { role: "owner" },
  });

  console.log("A criar conta de admin…");
  const passwordHash = await hashPassword("demo12345");

  const adminEmail = "admin@capcapacity.tech";
  const admin = await db.user.upsert({
    where: { email: adminEmail },
    update: { name: "Admin CapCapacity", emailVerified: true, locale: "pt" },
    create: {
      id: randomUUID(),
      name: "Admin CapCapacity",
      email: adminEmail,
      emailVerified: true,
      locale: "pt",
    },
  });

  await db.account.deleteMany({ where: { userId: admin.id } });
  await db.account.create({
    data: {
      id: randomUUID(),
      accountId: admin.id,
      providerId: "credential",
      userId: admin.id,
      password: passwordHash,
    },
  });

  console.log("A preparar os 5 matches da necessidade principal…");
  const existingDemoNeed = await db.need.findFirst({
    where: {
      organizationId: demo.id,
      categoryId: cncCategoryId,
      status: "ACTIVE",
    },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  if (!existingDemoNeed) {
    throw new Error("Necessidade CNC da Oficina Demo não encontrada.");
  }

  await db.need.update({
    where: { id: existingDemoNeed.id },
    data: {
      title: "Torneamento CNC de casquilhos em aço inox 316L — 8.000 peças/mês",
      description:
        "Precisamos de um parceiro para torneamento de casquilhos em aço inox 316L, com entrega semanal, controlo dimensional e capacidade para 8.000 peças por mês.",
      attributes: {
        productionType: "Torneamento",
        materials: ["aço inox 316L"],
        monthlyCapacity: 8000,
        minimumOrderQuantity: 10,
      } as Prisma.InputJsonValue,
      publishedAt: daysAgo(1),
    },
    select: { id: true },
  });

  const matchOffers = [
    {
      slug: "metalurgica-do-ave",
      title: "Torneamento CNC de aço inox 316L — 9.000 peças/mês",
      description:
        "Torno CNC de 6 eixos para casquilhos em aço inox 316L, com controlo dimensional e entrega semanal.",
      attributes: {
        productionType: "Torneamento",
        materials: ["aço inox 316L"],
        monthlyCapacity: 9000,
        minimumOrderQuantity: 10,
      },
    },
    {
      slug: "precisao-norte",
      title: "Torneamento CNC de precisão — 8.500 peças/mês",
      description:
        "Torneamento CNC de precisão para peças em aço inox 316L, com tolerâncias apertadas e relatório dimensional.",
      attributes: {
        productionType: "Torneamento CNC",
        materials: ["aço inox 316L"],
        monthlyCapacity: 8500,
        minimumOrderQuantity: 20,
      },
    },
    {
      slug: "metalomecanica-de-braga",
      title: "Torneamento CNC — 8.000 peças/mês",
      description:
        "Capacidade dedicada de torneamento para casquilhos em aço inox 316L, com inspeção final incluída.",
      attributes: {
        productionType: "Torneamento",
        materials: ["aço inox 316L"],
        monthlyCapacity: 8000,
        minimumOrderQuantity: 50,
      },
    },
    {
      slug: "moldes-do-sousa",
      title: "Torneamento CNC para séries médias — 8.000 peças/mês",
      description:
        "Torneamento CNC para séries médias em aço inox 316L, com planeamento semanal e embalagem incluída.",
      attributes: {
        productionType: "Torneamento CNC",
        materials: ["aço inox 316L"],
        monthlyCapacity: 8000,
        minimumOrderQuantity: 100,
      },
    },
    {
      slug: "serralharia-central",
      title: "Torneamento CNC de casquilhos — 8.000 peças/mês",
      description:
        "Torneamento CNC de casquilhos em aço inox 316L, com controlo dimensional e entrega faseada.",
      attributes: {
        productionType: "Torneamento CNC",
        materials: ["aço inox 316L"],
        monthlyCapacity: 8000,
        minimumOrderQuantity: 1000,
      },
    },
  ] as const;

  for (const [index, offer] of matchOffers.entries()) {
    const org = orgBySlug.get(offer.slug);

    if (!org) {
      throw new Error(`Empresa ${offer.slug} não encontrada para os matches.`);
    }

    await createOffer(db, {
      organizationId: org.id,
      categoryId: cncCategoryId,
      title: offer.title,
      description: offer.description,
      attributes: offer.attributes,
      ageDays: 1 + index,
    });
  }

  console.log("A criar publicações de apoio aos negócios…");
  const secondaryNeed = await createNeed(db, {
    organizationId: demo.id,
    categoryId: storageCategoryId,
    title: "Armazenagem de contentores — 400 m²",
    description:
      "Precisamos de 400 m² para contentores e produtos embalados, com acesso diário e controlo de temperatura.",
    attributes: {
      storageType: "Contentores",
      availableArea: 400,
      temperatureControlled: true,
    },
    ageDays: 2,
  });

  const equipmentNeed = await createNeed(db, {
    organizationId: demo.id,
    categoryId: equipmentCategoryId,
    title: "Aluguer de empilhador retrátil 2,5 t",
    description:
      "Precisamos de um empilhador retrátil de 2,5 t para apoio à expedição durante três meses.",
    attributes: {
      equipmentType: "Empilhador retrátil 2,5 t",
      availability: "Imediata",
    },
    ageDays: 3,
  });

  const carbonNeed = await createNeed(db, {
    organizationId: demo.id,
    categoryId: cncCategoryId,
    title: "Torneamento CNC de peças em aço carbono — 3.000 peças/mês",
    description:
      "Torneamento de peças em aço carbono para equipamento industrial, com entrega quinzenal.",
    attributes: {
      productionType: "Torneamento",
      materials: ["aço carbono"],
      monthlyCapacity: 3000,
      minimumOrderQuantity: 10,
    },
    ageDays: 4,
  });

  const demoOffer = await db.offer.findFirst({
    where: {
      organizationId: demo.id,
      categoryId: cncCategoryId,
      status: "ACTIVE",
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, title: true },
  });

  if (!demoOffer) {
    throw new Error("Oferta CNC da Oficina Demo não encontrada.");
  }

  const receivedOffers = {
    carbonFromMetalurgica: await createOffer(db, {
      organizationId: metalurgica.id,
      categoryId: cncCategoryId,
      title: "Torneamento CNC em aço carbono — 4.000 peças/mês",
      description:
        "Torneamento CNC para peças em aço carbono, com controlo dimensional e entrega quinzenal.",
      attributes: {
        productionType: "Torneamento",
        materials: ["aço carbono"],
        monthlyCapacity: 4000,
        minimumOrderQuantity: 20,
      },
      ageDays: 6,
    }),
    carbonFromPrecisao: await createOffer(db, {
      organizationId: requireOrg("precisao-norte").id,
      categoryId: cncCategoryId,
      title: "Torneamento CNC de precisão em aço carbono",
      description:
        "Torneamento CNC de precisão para peças em aço carbono, com tolerâncias apertadas.",
      attributes: {
        productionType: "Torneamento CNC",
        materials: ["aço carbono"],
        monthlyCapacity: 3500,
        minimumOrderQuantity: 10,
      },
      ageDays: 7,
    }),
    storageFromArmazens: await createOffer(db, {
      organizationId: requireOrg("armazens-norte").id,
      categoryId: storageCategoryId,
      title: "Armazenagem de contentores — 500 m²",
      description:
        "Área de 500 m² para contentores com controlo de temperatura e acesso diário.",
      attributes: {
        storageType: "Contentores",
        availableArea: 500,
        temperatureControlled: true,
      },
      ageDays: 5,
    }),
    storageFromLogistica: await createOffer(db, {
      organizationId: requireOrg("logistica-douro").id,
      categoryId: storageCategoryId,
      title: "Armazenagem de contentores — 450 m²",
      description:
        "Armazém com 450 m² para contentores, cais de carga e gestão de stock.",
      attributes: {
        storageType: "Contentores",
        availableArea: 450,
        temperatureControlled: true,
      },
      ageDays: 8,
    }),
    equipmentFromLima: await createOffer(db, {
      organizationId: requireOrg("maquinaria-lima").id,
      categoryId: equipmentCategoryId,
      title: "Empilhador retrátil 2,5 t",
      description:
        "Empilhador retrátil de 2,5 t com carregador e assistência, disponível por três meses.",
      attributes: {
        equipmentType: "Empilhador retrátil 2,5 t",
        availability: "Imediata",
      },
      ageDays: 4,
    }),
    carbonFromMoldes: await createOffer(db, {
      organizationId: requireOrg("moldes-do-sousa").id,
      categoryId: cncCategoryId,
      title: "Torneamento CNC em aço carbono — 3.500 peças/mês",
      description:
        "Torneamento CNC para peças em aço carbono, com entrega faseada.",
      attributes: {
        productionType: "Torneamento CNC",
        materials: ["aço carbono"],
        monthlyCapacity: 3500,
        minimumOrderQuantity: 100,
      },
      ageDays: 9,
    }),
    equipmentFromBeira: await createOffer(db, {
      organizationId: requireOrg("equipamentos-beira").id,
      categoryId: equipmentCategoryId,
      title: "Empilhador retrátil 2,5 t — aluguer",
      description:
        "Empilhador retrátil de 2,5 t para aluguer, com manutenção incluída.",
      attributes: {
        equipmentType: "Empilhador retrátil 2,5 t",
        availability: "2 semanas",
      },
      ageDays: 10,
    }),
    carbonFromFundicao: await createOffer(db, {
      organizationId: requireOrg("fundicao-do-lima").id,
      categoryId: cncCategoryId,
      title: "Torneamento CNC em aço carbono — 3.500 peças/mês",
      description:
        "Torneamento CNC para peças em aço carbono, com controlo dimensional e entrega quinzenal.",
      attributes: {
        productionType: "Torneamento",
        materials: ["aço carbono"],
        monthlyCapacity: 3500,
        minimumOrderQuantity: 50,
      },
      ageDays: 4,
    }),
    storageFromAtlantico: await createOffer(db, {
      organizationId: requireOrg("armazem-atlantico").id,
      categoryId: storageCategoryId,
      title: "Armazenagem de contentores — 600 m²",
      description:
        "Armazém com 600 m² para contentores, cais de carga e acesso diário.",
      attributes: {
        storageType: "Contentores",
        availableArea: 600,
        temperatureControlled: true,
      },
      ageDays: 5,
    }),
  };

  const sentNeeds = {
    fromConstrucoes: await createNeed(db, {
      organizationId: requireOrg("construcoes-silva").id,
      categoryId: cncCategoryId,
      title: "Fresagem de ferragens em aço — 500 un/mês",
      description:
        "Ferragens metálicas para reabilitação industrial, 500 unidades por mês.",
      attributes: {
        productionType: "Fresagem",
        materials: ["aço"],
        monthlyCapacity: 500,
        minimumOrderQuantity: 10,
      },
      ageDays: 6,
    }),
    fromCeramica: await createNeed(db, {
      organizationId: requireOrg("ceramica-do-vouga").id,
      categoryId: cncCategoryId,
      title: "Fresagem de moldes em alumínio — 300 un/mês",
      description:
        "Fresagem de moldes em alumínio para a coleção de outono, lotes de 20 a 30 unidades.",
      attributes: {
        productionType: "Fresagem",
        materials: ["alumínio"],
        monthlyCapacity: 300,
        minimumOrderQuantity: 5,
      },
      ageDays: 7,
    }),
    fromMetalomecanica: await createNeed(db, {
      organizationId: requireOrg("metalomecanica-de-braga").id,
      categoryId: cncCategoryId,
      title: "Fresagem de componentes em alumínio — 800 un/mês",
      description:
        "Fresagem de componentes em alumínio 6082 para equipamento industrial.",
      attributes: {
        productionType: "Fresagem",
        materials: ["alumínio"],
        monthlyCapacity: 800,
        minimumOrderQuantity: 10,
      },
      ageDays: 8,
    }),
    fromEstamparia: await createNeed(db, {
      organizationId: requireOrg("estamparia-aveiro").id,
      categoryId: cncCategoryId,
      title: "Fresagem de ferramentas em aço — 400 un/mês",
      description:
        "Fresagem de ferramentas e componentes em aço para estampagem, com entrega mensal.",
      attributes: {
        productionType: "Fresagem",
        materials: ["aço"],
        monthlyCapacity: 400,
        minimumOrderQuantity: 10,
      },
      ageDays: 9,
    }),
  };

  console.log("A criar 7 negócios recebidos e 3 enviados…");
  const demoOwner = requireOwner("oficina-demo");

  const received = [
    {
      key: "in-requested",
      offer: receivedOffers.carbonFromMetalurgica,
      need: carbonNeed,
      from: metalurgica,
      status: "REQUESTED" as const,
      message:
        "Bom dia, temos capacidade de torneamento em aço carbono e gostaríamos de apresentar uma proposta.",
      ageDays: 1,
    },
    {
      key: "in-requested-fundicao",
      offer: receivedOffers.carbonFromFundicao,
      need: carbonNeed,
      from: requireOrg("fundicao-do-lima"),
      status: "REQUESTED" as const,
      message:
        "Temos capacidade de torneamento em aço carbono e podemos começar nas próximas duas semanas.",
      ageDays: 2,
    },
    {
      key: "in-requested-atlantico",
      offer: receivedOffers.storageFromAtlantico,
      need: secondaryNeed,
      from: requireOrg("armazem-atlantico"),
      status: "REQUESTED" as const,
      message:
        "Temos 600 m² disponíveis para contentores, com cais de carga e acesso diário.",
      ageDays: 3,
    },
    {
      key: "in-terms",
      offer: receivedOffers.carbonFromPrecisao,
      need: carbonNeed,
      from: requireOrg("precisao-norte"),
      status: "ACCEPTED" as const,
      message:
        "Podemos apoiar com torneamento de precisão em aço carbono. Segue a nossa disponibilidade.",
      ageDays: 6,
      acceptedAgeDays: 5,
    },
    {
      key: "in-progress",
      offer: receivedOffers.storageFromArmazens,
      need: secondaryNeed,
      from: requireOrg("armazens-norte"),
      status: "ACCEPTED" as const,
      message:
        "Temos 500 m² disponíveis para contentores, com controlo de temperatura.",
      ageDays: 12,
      acceptedAgeDays: 10,
    },
    {
      key: "in-completed",
      offer: receivedOffers.storageFromLogistica,
      need: secondaryNeed,
      from: requireOrg("logistica-douro"),
      status: "ACCEPTED" as const,
      message:
        "Conseguimos alocar 450 m² para contentores já na próxima semana.",
      ageDays: 38,
      acceptedAgeDays: 34,
    },
    {
      key: "in-delivered",
      offer: receivedOffers.equipmentFromLima,
      need: equipmentNeed,
      from: requireOrg("maquinaria-lima"),
      status: "ACCEPTED" as const,
      message:
        "Temos o empilhador retrátil disponível para aluguer de três meses.",
      ageDays: 18,
      acceptedAgeDays: 16,
    },
    {
      key: "in-declined",
      offer: receivedOffers.carbonFromMoldes,
      need: carbonNeed,
      from: requireOrg("moldes-do-sousa"),
      status: "DECLINED" as const,
      message:
        "Podemos ajudar com torneamento em aço carbono, mas só a partir de 3.500 peças.",
      ageDays: 20,
    },
    {
      key: "in-expired",
      offer: receivedOffers.equipmentFromBeira,
      need: equipmentNeed,
      from: requireOrg("equipamentos-beira"),
      status: "EXPIRED" as const,
      message:
        "Temos empilhador retrátil para aluguer, com disponibilidade em duas semanas.",
      ageDays: 25,
    },
  ];

  const receivedIntros = new Map<string, { id: string }>();

  for (const item of received) {
    const owner = requireOwner(item.from.slug);
    const intro = await createIntroduction(db, {
      key: item.key,
      offerId: null,
      needId: item.need.id,
      fromOrg: item.from,
      toOrg: demo,
      requestedByUserId: owner.id,
      requesterListingId: item.offer.id,
      status: item.status,
      message: item.message,
      ageDays: item.ageDays,
      acceptedAgeDays: item.acceptedAgeDays,
      expiresInDays: 21,
    });
    receivedIntros.set(item.key, intro);
  }

  const sent = [
    {
      key: "out-requested",
      need: sentNeeds.fromConstrucoes,
      to: requireOrg("construcoes-silva"),
      status: "REQUESTED" as const,
      message:
        "Bom dia, temos capacidade de fresagem CNC e acreditamos que podemos apoiar esta necessidade.",
      ageDays: 2,
    },
    {
      key: "out-requested-estamparia",
      need: sentNeeds.fromEstamparia,
      to: requireOrg("estamparia-aveiro"),
      status: "REQUESTED" as const,
      message:
        "Temos capacidade de fresagem para ferramentas em aço e podemos responder já este mês.",
      ageDays: 4,
    },
    {
      key: "out-completed",
      need: sentNeeds.fromCeramica,
      to: requireOrg("ceramica-do-vouga"),
      status: "ACCEPTED" as const,
      message:
        "Podemos produzir os moldes em alumínio com entrega faseada e controlo dimensional.",
      ageDays: 30,
      acceptedAgeDays: 27,
    },
    {
      key: "out-progress",
      need: sentNeeds.fromMetalomecanica,
      to: requireOrg("metalomecanica-de-braga"),
      status: "ACCEPTED" as const,
      message:
        "Temos capacidade para os componentes em alumínio 6082 e propomos começar em duas semanas.",
      ageDays: 9,
      acceptedAgeDays: 7,
    },
  ];

  const sentIntros = new Map<string, { id: string }>();

  for (const item of sent) {
    const intro = await createIntroduction(db, {
      key: item.key,
      offerId: null,
      needId: item.need.id,
      fromOrg: demo,
      toOrg: item.to,
      requestedByUserId: demoOwner.id,
      requesterListingId: demoOffer.id,
      status: item.status,
      message: item.message,
      ageDays: item.ageDays,
      acceptedAgeDays: item.acceptedAgeDays,
      expiresInDays: 21,
    });
    sentIntros.set(item.key, intro);
  }

  console.log("A criar deals, milestones, reviews e comissões…");
  const inTerms = requireIntro(receivedIntros, "in-terms");
  const inProgress = requireIntro(receivedIntros, "in-progress");
  const inCompleted = requireIntro(receivedIntros, "in-completed");
  const inDelivered = requireIntro(receivedIntros, "in-delivered");
  const outCompleted = requireIntro(sentIntros, "out-completed");
  const outProgress = requireIntro(sentIntros, "out-progress");

  const dealTerms = await createDeal(db, {
    introductionId: inTerms.id,
    buyerOrganizationId: demo.id,
    supplierOrganizationId: requireOrg("precisao-norte").id,
    title: "Torneamento CNC de casquilhos em aço carbono",
    scope: "Série piloto de 3.000 peças, com controlo dimensional.",
    amount: 18400,
    status: "DRAFT",
    ageDays: 5,
  });

  const dealProgress = await createDeal(db, {
    introductionId: inProgress.id,
    buyerOrganizationId: demo.id,
    supplierOrganizationId: requireOrg("armazens-norte").id,
    title: "Armazenagem de contentores — 450 m²",
    scope: "Armazenagem de contentores durante 6 meses, com acesso diário.",
    amount: 26750,
    status: "IN_PROGRESS",
    ageDays: 10,
    termsAcceptedAgeDays: 9,
    acceptedAgeDays: 9,
  });

  const dealCompleted = await createDeal(db, {
    introductionId: inCompleted.id,
    buyerOrganizationId: demo.id,
    supplierOrganizationId: requireOrg("logistica-douro").id,
    title: "Armazenagem de contentores — 450 m²",
    scope:
      "Armazenagem de contentores durante 3 meses, com picking e expedição.",
    amount: 32900,
    status: "COMPLETED",
    ageDays: 34,
    termsAcceptedAgeDays: 33,
    acceptedAgeDays: 33,
    completedAgeDays: 5,
  });

  const dealDelivered = await createDeal(db, {
    introductionId: inDelivered.id,
    buyerOrganizationId: demo.id,
    supplierOrganizationId: requireOrg("maquinaria-lima").id,
    title: "Aluguer de empilhador retrátil 2,5 t",
    scope: "Aluguer de empilhador retrátil durante 3 meses, com assistência.",
    amount: 14200,
    status: "DELIVERED",
    ageDays: 16,
    termsAcceptedAgeDays: 15,
    acceptedAgeDays: 15,
  });

  const dealOutCompleted = await createDeal(db, {
    introductionId: outCompleted.id,
    buyerOrganizationId: requireOrg("ceramica-do-vouga").id,
    supplierOrganizationId: demo.id,
    title: "Fresagem de moldes em alumínio",
    scope: "Produção de 20 moldes em alumínio, com ensaio de primeira peça.",
    amount: 21600,
    status: "COMPLETED",
    ageDays: 27,
    termsAcceptedAgeDays: 26,
    acceptedAgeDays: 26,
    completedAgeDays: 8,
  });

  const dealOutProgress = await createDeal(db, {
    introductionId: outProgress.id,
    buyerOrganizationId: requireOrg("metalomecanica-de-braga").id,
    supplierOrganizationId: demo.id,
    title: "Fresagem de componentes em alumínio 6082",
    scope: "Série de 800 componentes, com entrega quinzenal.",
    amount: 9800,
    status: "IN_PROGRESS",
    ageDays: 7,
    termsAcceptedAgeDays: 6,
    acceptedAgeDays: 6,
  });

  await createDealEvents(db, dealTerms.id, demoOwner.id, demo.id, [
    { type: "DEAL_CREATED", ageDays: 5 },
    { type: "CONTACT_REVEALED", ageDays: 5 },
  ]);

  await createDealEvents(db, dealProgress.id, demoOwner.id, demo.id, [
    { type: "DEAL_CREATED", ageDays: 10 },
    { type: "TERMS_ACCEPTED", ageDays: 9 },
    { type: "CONTACT_REVEALED", ageDays: 9 },
    { type: "DEAL_STATUS_CHANGED", ageDays: 9, payload: { to: "IN_PROGRESS" } },
  ]);

  await createDealEvents(db, dealCompleted.id, demoOwner.id, demo.id, [
    { type: "DEAL_CREATED", ageDays: 34 },
    { type: "TERMS_ACCEPTED", ageDays: 33 },
    { type: "CONTACT_REVEALED", ageDays: 33 },
    { type: "DEAL_STATUS_CHANGED", ageDays: 6, payload: { to: "IN_PROGRESS" } },
    { type: "DEAL_STATUS_CHANGED", ageDays: 5, payload: { to: "COMPLETED" } },
    { type: "REVIEW_CREATED", ageDays: 4 },
  ]);

  await createDealEvents(db, dealDelivered.id, demoOwner.id, demo.id, [
    { type: "DEAL_CREATED", ageDays: 16 },
    { type: "TERMS_ACCEPTED", ageDays: 15 },
    { type: "CONTACT_REVEALED", ageDays: 15 },
    { type: "DEAL_STATUS_CHANGED", ageDays: 4, payload: { to: "DELIVERED" } },
  ]);

  await createDealEvents(db, dealOutCompleted.id, demoOwner.id, demo.id, [
    { type: "DEAL_CREATED", ageDays: 27 },
    { type: "TERMS_ACCEPTED", ageDays: 26 },
    { type: "CONTACT_REVEALED", ageDays: 26 },
    { type: "DEAL_STATUS_CHANGED", ageDays: 8, payload: { to: "COMPLETED" } },
    { type: "REVIEW_CREATED", ageDays: 7 },
  ]);

  await createDealEvents(db, dealOutProgress.id, demoOwner.id, demo.id, [
    { type: "DEAL_CREATED", ageDays: 7 },
    { type: "TERMS_ACCEPTED", ageDays: 6 },
    { type: "CONTACT_REVEALED", ageDays: 6 },
    { type: "DEAL_STATUS_CHANGED", ageDays: 6, payload: { to: "IN_PROGRESS" } },
  ]);

  await createMilestone(db, dealProgress.id, {
    title: "Reserva de espaço",
    amount: 10700,
    status: "FUNDED",
    sortOrder: 1,
    dueInDays: -5,
  });
  await createMilestone(db, dealProgress.id, {
    title: "Armazenagem — 1.º mês",
    amount: 10700,
    status: "PENDING",
    sortOrder: 2,
    dueInDays: 10,
  });
  await createMilestone(db, dealProgress.id, {
    title: "Armazenagem — 2.º mês",
    amount: 5350,
    status: "PENDING",
    sortOrder: 3,
    dueInDays: 40,
  });

  for (const [index, title] of [
    "Armazenagem — 1.º mês",
    "Armazenagem — 2.º mês",
    "Armazenagem — 3.º mês",
  ].entries()) {
    await createMilestone(db, dealCompleted.id, {
      title,
      amount: index === 2 ? 6900 : 13000,
      status: "RELEASED",
      sortOrder: index + 1,
      dueInDays: -20 + index * 10,
    });
  }

  await createMilestone(db, dealDelivered.id, {
    title: "Entrega do empilhador",
    amount: 7100,
    status: "SUBMITTED",
    sortOrder: 1,
    dueInDays: -2,
  });
  await createMilestone(db, dealDelivered.id, {
    title: "Aceitação final",
    amount: 7100,
    status: "PENDING",
    sortOrder: 2,
    dueInDays: 15,
  });

  for (const [index, title] of [
    "Moldes — 1.º lote",
    "Moldes — 2.º lote",
  ].entries()) {
    await createMilestone(db, dealOutCompleted.id, {
      title,
      amount: 10800,
      status: "RELEASED",
      sortOrder: index + 1,
      dueInDays: -20 + index * 10,
    });
  }

  await createMilestone(db, dealOutProgress.id, {
    title: "Componentes — 1.º lote",
    amount: 4900,
    status: "FUNDED",
    sortOrder: 1,
    dueInDays: -3,
  });
  await createMilestone(db, dealOutProgress.id, {
    title: "Componentes — 2.º lote",
    amount: 4900,
    status: "PENDING",
    sortOrder: 2,
    dueInDays: 12,
  });

  await createReview(db, {
    dealId: dealCompleted.id,
    authorOrganizationId: demo.id,
    subjectOrganizationId: requireOrg("logistica-douro").id,
    role: "BUYER",
    rating: 5,
    comment: "Espaço impecável e equipa sempre disponível.",
    ageDays: 4,
  });
  await createReview(db, {
    dealId: dealCompleted.id,
    authorOrganizationId: requireOrg("logistica-douro").id,
    subjectOrganizationId: demo.id,
    role: "SUPPLIER",
    rating: 4,
    comment: "Cliente organizado, com planeamento claro.",
    ageDays: 4,
  });
  await createReview(db, {
    dealId: dealOutCompleted.id,
    authorOrganizationId: requireOrg("ceramica-do-vouga").id,
    subjectOrganizationId: demo.id,
    role: "BUYER",
    rating: 5,
    comment: "Moldes entregues dentro do prazo e com boa qualidade.",
    ageDays: 7,
  });
  await createReview(db, {
    dealId: dealOutCompleted.id,
    authorOrganizationId: demo.id,
    subjectOrganizationId: requireOrg("ceramica-do-vouga").id,
    role: "SUPPLIER",
    rating: 5,
    comment: "Briefing claro e aprovação rápida.",
    ageDays: 7,
  });

  await db.commissionInvoice.create({
    data: {
      id: randomUUID(),
      dealId: dealCompleted.id,
      number: "CC-2026-0001",
      amount: 1645,
      status: "PAID",
      issuedAt: daysAgo(5),
      paidAt: daysAgo(3),
    },
  });
  await db.commissionInvoice.create({
    data: {
      id: randomUUID(),
      dealId: dealOutCompleted.id,
      number: "CC-2026-0002",
      amount: 1080,
      status: "PAID",
      issuedAt: daysAgo(8),
      paidAt: daysAgo(6),
    },
  });
  await db.commissionInvoice.create({
    data: {
      id: randomUUID(),
      dealId: dealDelivered.id,
      number: "CC-2026-0003",
      amount: 710,
      status: "PENDING",
      issuedAt: daysAgo(4),
    },
  });

  await db.dealReport.create({
    data: {
      id: randomUUID(),
      introductionId: inCompleted.id,
      reporterOrganizationId: demo.id,
      reporterUserId: demoOwner.id,
      counterpartOrganizationId: requireOrg("logistica-douro").id,
      amount: 32900,
      closedAt: daysAgo(5),
      status: "CONFIRMED",
      commissionRate: 0.05,
      commissionAmount: 1645,
      invoiceStatus: "PAID",
      invoiceNumber: "CC-2026-0001",
      invoicedAt: daysAgo(5),
      paidAt: daysAgo(3),
      confirmedAt: daysAgo(4),
      confirmedByUserId: admin.id,
    },
  });
  await db.dealReport.create({
    data: {
      id: randomUUID(),
      introductionId: inProgress.id,
      reporterOrganizationId: requireOrg("armazens-norte").id,
      reporterUserId: requireOwner("armazens-norte").id,
      counterpartOrganizationId: demo.id,
      amount: 26750,
      closedAt: daysAgo(2),
      status: "REPORTED",
      commissionRate: 0.05,
      commissionAmount: 1337.5,
      invoiceStatus: "PENDING",
      notes: "Aguarda confirmação da Oficina Demo.",
    },
  });

  console.log("A criar feedback curado…");
  const feedbacks: Array<{
    intro: { id: string };
    demoRating: number;
    counterpartRating: number;
    counterpart: Org;
    ageDays: number;
  }> = [
    {
      intro: inTerms,
      demoRating: 5,
      counterpartRating: 4,
      counterpart: requireOrg("precisao-norte"),
      ageDays: 4,
    },
    {
      intro: inProgress,
      demoRating: 4,
      counterpartRating: 5,
      counterpart: requireOrg("armazens-norte"),
      ageDays: 8,
    },
    {
      intro: inCompleted,
      demoRating: 5,
      counterpartRating: 4,
      counterpart: requireOrg("logistica-douro"),
      ageDays: 4,
    },
    {
      intro: inDelivered,
      demoRating: 4,
      counterpartRating: 5,
      counterpart: requireOrg("maquinaria-lima"),
      ageDays: 3,
    },
    {
      intro: outCompleted,
      demoRating: 5,
      counterpartRating: 4,
      counterpart: requireOrg("ceramica-do-vouga"),
      ageDays: 7,
    },
    {
      intro: outProgress,
      demoRating: 4,
      counterpartRating: 5,
      counterpart: requireOrg("metalomecanica-de-braga"),
      ageDays: 5,
    },
  ];

  for (const [index, item] of feedbacks.entries()) {
    await createFeedback(db, {
      introductionId: item.intro.id,
      authorOrganizationId: item.counterpart.id,
      subjectOrganizationId: demo.id,
      overall: item.demoRating,
      ageDays: item.ageDays,
      comment: feedbackComment(index),
    });
    await createFeedback(db, {
      introductionId: item.intro.id,
      authorOrganizationId: demo.id,
      subjectOrganizationId: item.counterpart.id,
      overall: item.counterpartRating,
      ageDays: item.ageDays,
      comment: feedbackComment(index + 3),
    });
  }

  console.log("A deixar apenas 3 negócios recebidos pendentes…");
  const keepIntroIds = [
    "in-requested",
    "in-requested-fundicao",
    "in-requested-atlantico",
  ].map((key) => requireIntro(receivedIntros, key).id);
  const demoDealWhere = {
    OR: [{ buyerOrganizationId: demo.id }, { supplierOrganizationId: demo.id }],
  };

  await db.commissionInvoice.deleteMany({
    where: { deal: demoDealWhere },
  });
  await db.dealEvent.deleteMany({ where: { deal: demoDealWhere } });
  await db.milestone.deleteMany({ where: { deal: demoDealWhere } });
  await db.review.deleteMany({ where: { deal: demoDealWhere } });
  await db.dealReport.deleteMany({
    where: {
      OR: [
        { reporterOrganizationId: demo.id },
        { counterpartOrganizationId: demo.id },
      ],
    },
  });
  await db.deal.deleteMany({ where: demoDealWhere });
  await db.introduction.deleteMany({
    where: {
      OR: [{ fromOrganizationId: demo.id }, { toOrganizationId: demo.id }],
      id: { notIn: keepIntroIds },
    },
  });

  console.log("A recriar a reputação da demo sem negócios visíveis…");
  const reputationIntros = await db.introduction.findMany({
    where: {
      status: "ACCEPTED",
      fromOrganizationId: { not: demo.id },
      toOrganizationId: { not: demo.id },
    },
    select: { id: true, fromOrganizationId: true, toOrganizationId: true },
    take: 12,
  });
  const authorCandidates = organizations.filter((org) => org.id !== demo.id);
  const usedAuthors = new Set<string>();
  const demoRatings = [5, 4, 5, 4, 5, 4];
  let demoFeedbackCreated = 0;

  for (const intro of reputationIntros) {
    const author = authorCandidates.find(
      (org) =>
        org.id !== intro.fromOrganizationId &&
        org.id !== intro.toOrganizationId &&
        !usedAuthors.has(org.id),
    );

    if (!author) {
      continue;
    }

    const overall = demoRatings[demoFeedbackCreated] ?? 5;
    await db.opportunityFeedback.create({
      data: {
        introductionId: intro.id,
        authorOrganizationId: author.id,
        subjectOrganizationId: demo.id,
        overall,
        communication: overall,
        quality: clampRating(overall),
        timeliness: clampRating(overall - 1),
        wouldRecommend: overall >= 4,
        comment: feedbackComment(demoFeedbackCreated),
        createdAt: daysAgo(12 + demoFeedbackCreated * 3),
        updatedAt: daysAgo(12 + demoFeedbackCreated * 3),
      },
    });

    usedAuthors.add(author.id);
    demoFeedbackCreated += 1;

    if (demoFeedbackCreated === demoRatings.length) {
      break;
    }
  }

  if (demoFeedbackCreated < demoRatings.length) {
    throw new Error("Não foi possível recriar a reputação da demo.");
  }

  console.log("A reduzir as correspondências aos 5 exemplos…");
  await db.need.updateMany({
    where: {
      id: { in: [secondaryNeed.id, equipmentNeed.id, carbonNeed.id] },
    },
    data: { status: "PAUSED" },
  });
  await db.offer.update({
    where: { id: demoOffer.id },
    data: { status: "PAUSED" },
  });
  await createOffer(db, {
    organizationId: demo.id,
    categoryId: cncCategoryId,
    title: "Fresagem CNC de titânio — 300 h/mês",
    description:
      "Capacidade dedicada a fresagem de titânio para componentes técnicos, com controlo dimensional.",
    attributes: {
      productionType: "Fresagem",
      materials: ["titânio"],
      monthlyCapacity: 300,
      minimumOrderQuantity: 10,
    },
    ageDays: 2,
  });

  console.log("A remover contas de login não usadas…");
  await db.organization.deleteMany({ where: { slug: "vertice-industrial" } });
  await db.user.deleteMany({
    where: {
      email: { in: ["onboarding@capcapacity.pt", "nova@capcapacity.pt"] },
    },
  });
  await db.session.deleteMany({
    where: {
      user: { email: { notIn: ["demo@capcapacity.pt", adminEmail] } },
    },
  });
  await db.account.deleteMany({
    where: {
      user: { email: { notIn: ["demo@capcapacity.pt", adminEmail] } },
    },
  });

  console.log("Cenário de demonstração criado.");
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
