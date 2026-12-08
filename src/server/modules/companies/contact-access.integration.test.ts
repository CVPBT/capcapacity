import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "@/server/api/root";
import type { Context } from "@/server/api/trpc";
import { getPrisma } from "@/server/db/client";
import { canSeeCompanyWebsite } from "@/server/modules/companies/contact-access";
import { acceptContract } from "@/server/modules/contracts/service";

const db = getPrisma();
const organizationIds: string[] = [];
const userIds: string[] = [];
const categoryIds: string[] = [];

type Caller = ReturnType<typeof appRouter.createCaller>;

type TestOrganization = {
  id: string;
  userId: string;
  role: string;
  slug: string;
};

let categoryId: string;
let target: TestOrganization;
let targetOfferId: string;
let targetNeedId: string;
const targetWebsite = `https://contact-access-${randomUUID()}.example`;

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
  options: { website?: string; contract?: boolean } = {},
): Promise<TestOrganization> {
  const id = randomUUID();
  const userId = randomUUID();
  const role = "owner";
  const slug = `contact-access-${label.toLowerCase()}-${randomUUID()}`;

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
      name: `Empresa contacto ${label}`,
      slug,
      metadata: JSON.stringify({
        sector: "cnc",
        companySize: "11-50",
        country: "PT",
        certifications: ["ISO 9001"],
      }),
    },
  });
  await db.companyProfile.create({
    data: {
      organizationId: id,
      website: options.website ?? null,
      city: "Porto",
      region: "PT-13",
      description: `Descrição da empresa ${label}`,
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

  return { id, userId, role, slug };
}

async function createIntroduction(args: {
  from: TestOrganization;
  to: TestOrganization;
  status: "REQUESTED" | "ACCEPTED";
  contactRevealedAt: Date | null;
}) {
  return db.introduction.create({
    data: {
      offerId: targetOfferId,
      fromOrganizationId: args.from.id,
      toOrganizationId: args.to.id,
      requestedByUserId: args.from.userId,
      status: args.status,
      contactRevealedAt: args.contactRevealedAt,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
    select: { id: true },
  });
}

async function detailFor(caller: Caller, kind: "offer" | "need", id: string) {
  return kind === "offer"
    ? caller.offer.byId({ id })
    : caller.need.byId({ id });
}

async function expectDetailWebsite(args: {
  caller: Caller;
  kind: "offer" | "need";
  expectedWebsite: string | null;
}) {
  const detail = await detailFor(
    args.caller,
    args.kind,
    args.kind === "offer" ? targetOfferId : targetNeedId,
  );

  expect(detail).not.toBeNull();

  if (args.expectedWebsite !== null) {
    expect(detail?.organization.identified).toBe(true);
    expect(
      detail?.organization.identified
        ? (detail.organization.profile?.website ?? null)
        : null,
    ).toBe(args.expectedWebsite);
    return;
  }

  expect(
    detail?.organization.identified
      ? (detail.organization.profile?.website ?? null)
      : null,
  ).toBeNull();
  expect(JSON.stringify(detail)).not.toContain(targetWebsite);
}

async function expectCompanyWebsite(args: {
  caller: Caller;
  slug: string;
  expectedWebsite: string | null;
}) {
  const company = await args.caller.company.bySlug({ slug: args.slug });

  expect(company).not.toBeNull();

  if (args.expectedWebsite !== null) {
    expect(company?.identified).toBe(true);
    expect(
      company?.identified ? (company.profile?.website ?? null) : null,
    ).toBe(args.expectedWebsite);
    return;
  }

  expect(
    company?.identified ? (company.profile?.website ?? null) : null,
  ).toBeNull();
  expect(JSON.stringify(company)).not.toContain(targetWebsite);
}

beforeAll(async () => {
  const category = await db.category.create({
    data: {
      name: "Categoria contacto",
      slug: `contact-access-${randomUUID()}`,
      attributeDefinitions: {
        create: [
          {
            name: "Capacidade",
            key: "capacity",
            dataType: "INTEGER",
            isRequired: false,
          },
        ],
      },
    },
    select: { id: true },
  });
  categoryId = category.id;
  categoryIds.push(category.id);

  target = await createOrganization("alvo", { website: targetWebsite });

  const offer = await db.offer.create({
    data: {
      organizationId: target.id,
      categoryId,
      title: "Oferta com website reservado",
      attributes: { capacity: 200, certifications: ["ISO 9001"] },
      status: "ACTIVE",
    },
    select: { id: true },
  });
  targetOfferId = offer.id;

  const need = await db.need.create({
    data: {
      organizationId: target.id,
      categoryId,
      title: "Necessidade com website reservado",
      attributes: { capacity: 150 },
      status: "ACTIVE",
    },
    select: { id: true },
  });
  targetNeedId = need.id;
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
  await db.companyProfile.deleteMany({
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

describe("website da empresa como canal de contacto", () => {
  it("esconde o website de quem não tem introdução aceite e revelada", async () => {
    const stranger = await createOrganization("estranha");
    const caller = callerFor(stranger);

    await expectCompanyWebsite({
      caller,
      slug: target.slug,
      expectedWebsite: null,
    });
    await expectDetailWebsite({
      caller,
      kind: "offer",
      expectedWebsite: null,
    });
    await expectDetailWebsite({
      caller,
      kind: "need",
      expectedWebsite: null,
    });
  });

  it("mostra o website à própria empresa", async () => {
    const caller = callerFor(target);

    await expectCompanyWebsite({
      caller,
      slug: target.slug,
      expectedWebsite: targetWebsite,
    });
    await expectDetailWebsite({
      caller,
      kind: "offer",
      expectedWebsite: targetWebsite,
    });
    await expectDetailWebsite({
      caller,
      kind: "need",
      expectedWebsite: targetWebsite,
    });
  });

  it("esconde o website com introdução aceite mas contactos ainda não revelados", async () => {
    const pending = await createOrganization("pendente");
    await createIntroduction({
      from: pending,
      to: target,
      status: "ACCEPTED",
      contactRevealedAt: null,
    });
    const caller = callerFor(pending);

    await expectCompanyWebsite({
      caller,
      slug: target.slug,
      expectedWebsite: null,
    });
    await expectDetailWebsite({
      caller,
      kind: "offer",
      expectedWebsite: null,
    });
    await expectDetailWebsite({
      caller,
      kind: "need",
      expectedWebsite: null,
    });
  });

  it("esconde o website de quem não tem contrato mesmo com contactos revelados", async () => {
    const noContract = await createOrganization("sem-contrato-revelada", {
      contract: false,
    });
    await createIntroduction({
      from: noContract,
      to: target,
      status: "ACCEPTED",
      contactRevealedAt: new Date(),
    });

    const caller = callerFor(noContract);

    expect(await canSeeCompanyWebsite(db, noContract.id, target.id)).toBe(
      false,
    );
    await expectCompanyWebsite({
      caller,
      slug: target.slug,
      expectedWebsite: null,
    });

    const offer = await caller.offer.publicById({ id: targetOfferId });
    const need = await caller.need.publicById({ id: targetNeedId });

    expect(JSON.stringify([offer, need])).not.toContain(targetWebsite);
  });

  it("esconde o website se a empresa visada não tiver contrato", async () => {
    const noContractCompany = await createOrganization("alvo-sem-contrato", {
      website: "https://sem-contrato.example",
      contract: false,
    });
    const viewer = await createOrganization("visitante-com-contrato");
    await createIntroduction({
      from: viewer,
      to: noContractCompany,
      status: "ACCEPTED",
      contactRevealedAt: new Date(),
    });

    expect(
      await canSeeCompanyWebsite(db, viewer.id, noContractCompany.id),
    ).toBe(false);
  });

  it("mostra o website após introdução aceite com contactos revelados", async () => {
    const revealedSender = await createOrganization("remetente");
    await createIntroduction({
      from: revealedSender,
      to: target,
      status: "ACCEPTED",
      contactRevealedAt: new Date(),
    });

    const senderCaller = callerFor(revealedSender);
    await expectCompanyWebsite({
      caller: senderCaller,
      slug: target.slug,
      expectedWebsite: targetWebsite,
    });
    await expectDetailWebsite({
      caller: senderCaller,
      kind: "offer",
      expectedWebsite: targetWebsite,
    });
    await expectDetailWebsite({
      caller: senderCaller,
      kind: "need",
      expectedWebsite: targetWebsite,
    });

    const revealedReceiver = await createOrganization("recetora");
    await createIntroduction({
      from: target,
      to: revealedReceiver,
      status: "ACCEPTED",
      contactRevealedAt: new Date(),
    });

    const receiverCaller = callerFor(revealedReceiver);
    await expectCompanyWebsite({
      caller: receiverCaller,
      slug: target.slug,
      expectedWebsite: targetWebsite,
    });
    await expectDetailWebsite({
      caller: receiverCaller,
      kind: "offer",
      expectedWebsite: targetWebsite,
    });
    await expectDetailWebsite({
      caller: receiverCaller,
      kind: "need",
      expectedWebsite: targetWebsite,
    });
  });
});

describe("identidade no mercado", () => {
  it("mostra a identidade ao visualizador com contrato ativo", async () => {
    const contractViewer = await createOrganization("com-contrato");
    const caller = callerFor(contractViewer);

    const offer = await caller.offer.publicById({ id: targetOfferId });

    expect(offer?.organization).toMatchObject({
      identified: true,
      name: "Empresa contacto alvo",
      slug: target.slug,
      profile: { city: "Porto", region: "PT-13", website: null },
    });
    expect(offer).toHaveProperty("attributes");
  });

  it("esconde a identidade de quem não tem contrato, mas mantém os valores", async () => {
    const noContract = await createOrganization("sem-contrato", {
      contract: false,
    });
    const caller = callerFor(noContract);

    const offer = await caller.offer.publicById({ id: targetOfferId });
    const list = await caller.offer.listPublic({ limit: 50 });
    const search = await caller.search.listings({
      kind: "offer",
      q: "website reservado",
      limit: 20,
    });
    const company = await caller.company.bySlug({ slug: target.slug });

    const targetItems = [
      offer,
      ...list.items.filter((item) => item.id === targetOfferId),
      ...search.items.filter((item) => item.id === targetOfferId),
    ];

    for (const item of targetItems) {
      expect(item?.organization).not.toHaveProperty("name");
      expect(item?.organization).not.toHaveProperty("slug");
      expect(item?.organization).not.toHaveProperty("profile");
      expect(item?.organization).toMatchObject({
        identified: false,
        blindProfile: {
          sector: "cnc",
          companySize: "small",
          region: "PT-13",
          country: "PT",
          certifications: ["ISO 9001"],
        },
      });
      expect(JSON.stringify(item)).not.toContain(targetWebsite);
    }

    expect(offer?.attributes).toMatchObject({
      capacity: 200,
      certifications: ["ISO 9001"],
    });
    expect(company).toMatchObject({
      identified: false,
      blindProfile: { region: "PT-13", country: "PT" },
    });
    expect(company).not.toHaveProperty("offers");
    expect(company).not.toHaveProperty("needs");
    expect(JSON.stringify(company)).not.toContain(targetWebsite);
  });
});
