import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "@/server/api/root";
import type { Context } from "@/server/api/trpc";
import { getPrisma } from "@/server/db/client";
import { acceptContract } from "@/server/modules/contracts/service";

const db = getPrisma();
const organizationIds: string[] = [];
const userIds: string[] = [];
const categoryIds: string[] = [];
let attributedCategoryId: string;
let plainCategoryId: string;

type Caller = ReturnType<typeof appRouter.createCaller>;

type TestOrganization = {
  id: string;
  userId: string;
  role: string;
};

function sessionFor(args: { organizationId: string | null; userId: string }) {
  return {
    session: {
      id: `session-${args.userId}`,
      activeOrganizationId: args.organizationId,
    },
    user: {
      id: args.userId,
      email: `user-${args.userId}@test.local`,
      name: "Utilizador de teste",
      emailVerified: true,
      locale: "pt",
    },
  } as unknown as Context["session"];
}

function buildContext(organization: TestOrganization): Context {
  return {
    db,
    session: sessionFor({
      organizationId: organization.id,
      userId: organization.userId,
    }),
    headers: new Headers(),
    locale: "pt",
    activeOrganizationId: organization.id,
    membership: {
      id: `member-${organization.userId}`,
      role: organization.role,
    },
  };
}

function callerFor(organization: TestOrganization): Caller {
  return appRouter.createCaller(buildContext(organization));
}

async function createOrganization(
  label: string,
  options: { contract?: boolean } = {},
): Promise<TestOrganization> {
  const id = randomUUID();
  const userId = randomUUID();
  const role = "owner";

  await db.user.create({
    data: {
      id: userId,
      name: `Utilizador ${label}`,
      email: `user-${userId}@test.local`,
    },
  });
  await db.organization.create({
    data: {
      id,
      name: `Empresa intro ${label}`,
      slug: `intro-${label.toLowerCase()}-${randomUUID()}`,
    },
  });
  await db.member.create({
    data: { id: randomUUID(), organizationId: id, userId, role },
  });

  organizationIds.push(id);
  userIds.push(userId);

  if (options.contract !== false) {
    await acceptContract({ db, organizationId: id, userId, role });
  }

  return { id, userId, role };
}

async function createOffer(args: {
  organizationId: string;
  categoryId: string;
  title: string;
  attributes?: Record<string, number>;
  createdAt?: Date;
}) {
  return db.offer.create({
    data: {
      organizationId: args.organizationId,
      categoryId: args.categoryId,
      title: args.title,
      attributes: args.attributes ?? {},
      status: "ACTIVE",
      ...(args.createdAt ? { createdAt: args.createdAt } : {}),
    },
    select: { id: true, title: true },
  });
}

async function createNeed(args: {
  organizationId: string;
  categoryId: string;
  title: string;
  status?: "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";
  attributes?: Record<string, number>;
  createdAt?: Date;
}) {
  return db.need.create({
    data: {
      organizationId: args.organizationId,
      categoryId: args.categoryId,
      title: args.title,
      attributes: args.attributes ?? {},
      status: args.status ?? "ACTIVE",
      ...(args.createdAt ? { createdAt: args.createdAt } : {}),
    },
    select: { id: true, title: true },
  });
}

beforeAll(async () => {
  const attributed = await db.category.create({
    data: {
      name: "Categoria com critérios (intro)",
      slug: `intro-attributed-${randomUUID()}`,
      attributeDefinitions: {
        create: [
          {
            name: "Capacidade",
            key: "capacity",
            dataType: "NUMBER",
            isRequired: true,
          },
        ],
      },
    },
    select: { id: true },
  });
  const plain = await db.category.create({
    data: {
      name: "Categoria sem critérios (intro)",
      slug: `intro-plain-${randomUUID()}`,
    },
    select: { id: true },
  });

  attributedCategoryId = attributed.id;
  plainCategoryId = plain.id;
  categoryIds.push(attributed.id, plain.id);
});

afterAll(async () => {
  await db.introduction.deleteMany({
    where: {
      OR: [
        { fromOrganizationId: { in: organizationIds } },
        { toOrganizationId: { in: organizationIds } },
      ],
    },
  });
  await db.offer.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.need.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.organizationContract.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.member.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.organization.deleteMany({
    where: { id: { in: organizationIds } },
  });
  await db.user.deleteMany({ where: { id: { in: userIds } } });
  await db.category.deleteMany({ where: { id: { in: categoryIds } } });
});

describe("interesse no detalhe da listagem", () => {
  it("usa a publicação ativa mais recente do tipo oposto quando não há correspondência pontuada", async () => {
    const requester = await createOrganization("Fallback");
    const targetOrganization = await createOrganization("Alvo");
    const requesterCaller = callerFor(requester);

    const targetOffer = await createOffer({
      organizationId: targetOrganization.id,
      categoryId: attributedCategoryId,
      title: "Oferta alvo",
      attributes: { capacity: 100 },
    });
    const olderNeed = await createNeed({
      organizationId: requester.id,
      categoryId: plainCategoryId,
      title: "Necessidade antiga",
      createdAt: new Date("2024-01-01T00:00:00.000Z"),
    });
    const recentNeed = await createNeed({
      organizationId: requester.id,
      categoryId: plainCategoryId,
      title: "Necessidade recente",
      createdAt: new Date("2025-01-01T00:00:00.000Z"),
    });

    const context = await requesterCaller.intro.requestContext({
      offerId: targetOffer.id,
    });

    expect(context).toEqual({
      isOwnListing: false,
      canRequest: true,
      ownListing: {
        id: recentNeed.id,
        title: recentNeed.title,
        kind: "need",
      },
      reason: null,
    });

    const introduction = await requesterCaller.intro.request({
      offerId: targetOffer.id,
      message: "Interesse sem correspondência de categoria.",
      acknowledgeTerms: true,
    });

    expect(introduction.status).toBe("REQUESTED");
    expect(introduction.offer?.id).toBe(targetOffer.id);
    expect(introduction.need).toBeNull();

    const stored = await db.introduction.findUniqueOrThrow({
      where: { id: introduction.id },
      select: { offerId: true, needId: true, requesterListingId: true },
    });

    expect(stored).toEqual({
      offerId: targetOffer.id,
      needId: null,
      requesterListingId: recentNeed.id,
    });
    expect(stored.requesterListingId).not.toBe(olderNeed.id);
  });

  it("usa o fallback quando a categoria alvo não tem critérios de correspondência", async () => {
    const requester = await createOrganization("Sem critérios");
    const targetOrganization = await createOrganization("Alvo sem critérios");
    const requesterCaller = callerFor(requester);

    const targetOffer = await createOffer({
      organizationId: targetOrganization.id,
      categoryId: plainCategoryId,
      title: "Oferta sem critérios",
    });
    const requesterNeed = await createNeed({
      organizationId: requester.id,
      categoryId: plainCategoryId,
      title: "Necessidade sem critérios",
    });

    const context = await requesterCaller.intro.requestContext({
      offerId: targetOffer.id,
    });

    expect(context).toEqual({
      isOwnListing: false,
      canRequest: true,
      ownListing: {
        id: requesterNeed.id,
        title: requesterNeed.title,
        kind: "need",
      },
      reason: null,
    });

    const introduction = await requesterCaller.intro.request({
      offerId: targetOffer.id,
      acknowledgeTerms: true,
    });

    const stored = await db.introduction.findUniqueOrThrow({
      where: { id: introduction.id },
      select: { offerId: true, needId: true, requesterListingId: true },
    });

    expect(stored).toEqual({
      offerId: targetOffer.id,
      needId: null,
      requesterListingId: requesterNeed.id,
    });
  });

  it("permite pedir introdução sem publicação ativa", async () => {
    const requester = await createOrganization("Sem listagem ativa");
    const targetOrganization = await createOrganization("Alvo sem fallback");
    const requesterCaller = callerFor(requester);

    const targetOffer = await createOffer({
      organizationId: targetOrganization.id,
      categoryId: attributedCategoryId,
      title: "Oferta alvo sem fallback",
      attributes: { capacity: 50 },
    });
    await createNeed({
      organizationId: requester.id,
      categoryId: plainCategoryId,
      title: "Necessidade em rascunho",
      status: "DRAFT",
    });

    const context = await requesterCaller.intro.requestContext({
      offerId: targetOffer.id,
    });

    expect(context).toEqual({
      isOwnListing: false,
      canRequest: true,
      ownListing: null,
      reason: null,
    });

    const introduction = await requesterCaller.intro.request({
      offerId: targetOffer.id,
      acknowledgeTerms: true,
    });

    const stored = await db.introduction.findUniqueOrThrow({
      where: { id: introduction.id },
      select: { offerId: true, needId: true, requesterListingId: true },
    });

    expect(stored).toEqual({
      offerId: targetOffer.id,
      needId: null,
      requesterListingId: null,
    });
  });

  it("marca a própria publicação e não permite pedir interesse", async () => {
    const organization = await createOrganization("Própria");
    const caller = callerFor(organization);

    const ownOffer = await createOffer({
      organizationId: organization.id,
      categoryId: attributedCategoryId,
      title: "Oferta própria",
      attributes: { capacity: 75 },
    });

    const context = await caller.intro.requestContext({
      offerId: ownOffer.id,
    });

    expect(context).toEqual({
      isOwnListing: true,
      canRequest: false,
      ownListing: null,
      reason: "OWN_LISTING",
    });

    await expect(
      caller.intro.request({
        offerId: ownOffer.id,
        acknowledgeTerms: true,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("mantém a exigência de contrato ativo no requestContext", async () => {
    const outsider = await createOrganization("Sem contrato", {
      contract: false,
    });
    const targetOrganization = await createOrganization("Alvo do contrato");
    const outsiderCaller = callerFor(outsider);

    const targetOffer = await createOffer({
      organizationId: targetOrganization.id,
      categoryId: attributedCategoryId,
      title: "Oferta para contrato",
      attributes: { capacity: 10 },
    });

    await expect(
      outsiderCaller.intro.requestContext({ offerId: targetOffer.id }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });

    await expect(
      outsiderCaller.intro.request({
        offerId: targetOffer.id,
        acknowledgeTerms: true,
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });
  });

  it("cancela uma introdução aceite e mantém o contacto revelado no histórico", async () => {
    const requester = await createOrganization("Cancelamento A");
    const targetOrganization = await createOrganization("Cancelamento B");

    const offer = await createOffer({
      organizationId: requester.id,
      categoryId: attributedCategoryId,
      title: "Oferta para cancelamento",
      attributes: { capacity: 10 },
    });
    const need = await createNeed({
      organizationId: targetOrganization.id,
      categoryId: attributedCategoryId,
      title: "Necessidade para cancelamento",
      attributes: { capacity: 10 },
    });
    const now = new Date();
    const introduction = await db.introduction.create({
      data: {
        id: randomUUID(),
        offerId: null,
        needId: need.id,
        requesterListingId: offer.id,
        fromOrganizationId: requester.id,
        toOrganizationId: targetOrganization.id,
        requestedByUserId: requester.userId,
        status: "ACCEPTED",
        fromTermsAcceptedAt: now,
        toTermsAcceptedAt: now,
        termsAcknowledgedAt: now,
        termsAcknowledgedByUserId: requester.userId,
        contactRevealedAt: now,
        expiresAt: new Date(now.getTime() + 86_400_000),
        activeKey: `cancel-${randomUUID()}`,
      },
      select: { id: true },
    });

    const result = await callerFor(requester).intro.cancel({
      id: introduction.id,
    });

    expect(result.status).toBe("CANCELLED");

    await expect(
      db.introduction.findUniqueOrThrow({
        where: { id: introduction.id },
        select: { status: true, contactRevealedAt: true, activeKey: true },
      }),
    ).resolves.toEqual({
      status: "CANCELLED",
      contactRevealedAt: now,
      activeKey: null,
    });
  });
});
