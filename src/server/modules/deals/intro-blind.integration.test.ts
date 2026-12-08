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
let categoryId: string;

type Caller = ReturnType<typeof appRouter.createCaller>;

type TestOrganization = {
  id: string;
  userId: string;
  role: string;
  name: string;
  slug: string;
  createdAt: Date;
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
  options: {
    contract?: boolean;
    name?: string;
    slug?: string;
    metadata?: Record<string, unknown>;
    profile?: {
      city?: string;
      region?: string;
      website?: string;
      description?: string;
    };
    createdAt?: Date;
  } = {},
): Promise<TestOrganization> {
  const id = randomUUID();
  const userId = randomUUID();
  const role = "owner";
  const name = options.name ?? `Empresa cega ${label}`;
  const slug = options.slug ?? `blind-${label.toLowerCase()}-${randomUUID()}`;
  const createdAt = options.createdAt ?? new Date();

  await db.user.create({
    data: {
      id: userId,
      name: `Utilizador ${label}`,
      email: `user-${userId}@test.local`,
    },
  });
  const organization = await db.organization.create({
    data: {
      id,
      name,
      slug,
      createdAt,
      metadata: options.metadata ? JSON.stringify(options.metadata) : null,
    },
    select: { createdAt: true },
  });

  if (options.profile) {
    await db.companyProfile.create({
      data: {
        organizationId: id,
        city: options.profile.city ?? null,
        region: options.profile.region ?? null,
        website: options.profile.website ?? null,
        description: options.profile.description ?? null,
      },
    });
  }

  await db.member.create({
    data: { id: randomUUID(), organizationId: id, userId, role },
  });

  organizationIds.push(id);
  userIds.push(userId);

  if (options.contract !== false) {
    await acceptContract({ db, organizationId: id, userId, role });
  }

  return {
    id,
    userId,
    role,
    name,
    slug,
    createdAt: organization.createdAt,
  };
}

async function createOffer(args: { organizationId: string; title: string }) {
  return db.offer.create({
    data: {
      organizationId: args.organizationId,
      categoryId,
      title: args.title,
      attributes: {},
      status: "ACTIVE",
    },
    select: { id: true, title: true },
  });
}

async function createNeed(args: { organizationId: string; title: string }) {
  return db.need.create({
    data: {
      organizationId: args.organizationId,
      categoryId,
      title: args.title,
      attributes: {},
      status: "ACTIVE",
    },
    select: { id: true, title: true },
  });
}

async function createIntroductionRecord(args: {
  from: TestOrganization;
  to: TestOrganization;
  status: "REQUESTED" | "ACCEPTED" | "DECLINED" | "EXPIRED";
  offerId: string;
}) {
  return db.introduction.create({
    data: {
      offerId: args.offerId,
      fromOrganizationId: args.from.id,
      toOrganizationId: args.to.id,
      requestedByUserId: args.from.userId,
      status: args.status,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
    select: { id: true },
  });
}

function expectNoSecret(
  serialized: string,
  secrets: Array<string | null | undefined>,
) {
  for (const secret of secrets) {
    if (secret) {
      expect(serialized).not.toContain(secret);
    }
  }
}

beforeAll(async () => {
  const category = await db.category.create({
    data: {
      name: "Categoria intro cega",
      slug: `intro-blind-${randomUUID()}`,
    },
    select: { id: true },
  });

  categoryId = category.id;
  categoryIds.push(category.id);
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

describe("perfil cego das introduções", () => {
  it("esconde a identidade do remetente em pedidos recebidos pendentes", async () => {
    const sender = await createOrganization("remetente", {
      name: "Metalúrgica Secreta Lda",
      slug: `metalurgica-secreta-${randomUUID()}`,
      metadata: {
        sector: "cnc",
        companySize: "11-50",
        country: "PT",
        certifications: ["ISO 9001", "AS9100"],
        contactName: "Contacto Secreto",
        contactEmail: "secreto@example.com",
      },
      profile: {
        city: "Rua Secreta 12, 4000-000 Porto",
        region: "PT-13",
        website: "https://segredo.example",
        description: "Descrição secreta que não pode ser revelada.",
      },
      createdAt: new Date("2024-05-01T10:00:00.000Z"),
    });
    const receiver = await createOrganization("recetora", {
      name: "Compradora Pública S.A.",
    });
    const senderCaller = callerFor(sender);
    const receiverCaller = callerFor(receiver);

    const targetOffer = await createOffer({
      organizationId: receiver.id,
      title: "Oferta pública da empresa recetora",
    });
    const requesterNeed = await createNeed({
      organizationId: sender.id,
      title: "Necessidade secreta do remetente",
    });

    const introduction = await senderCaller.intro.request({
      offerId: targetOffer.id,
      message: "Mensagem secreta do remetente.",
      acknowledgeTerms: true,
    });

    const list = await receiverCaller.intro.list({ direction: "inbox" });
    const item = list.find((entry) => entry.id === introduction.id);

    expect(item).toBeDefined();
    expect(item?.direction).toBe("inbox");
    expect(item?.status).toBe("REQUESTED");
    expect(item?.message).toBeNull();
    expect(item?.messageHidden).toBe(true);
    expect(item?.fromOrganization).toEqual({ id: "", name: "", slug: "" });
    expect(item?.counterpart).toEqual({ id: "", name: "", slug: "" });
    expect(item?.toOrganization).toEqual({
      id: receiver.id,
      name: receiver.name,
      slug: receiver.slug,
    });
    expect(item?.counterpartBlind).toMatchObject({
      sector: "cnc",
      companySize: "small",
      country: "PT",
      certifications: ["ISO 9001", "AS9100"],
      acceptedContactsCount: 0,
      reputation: {
        count: 0,
        published: false,
        averageOverall: null,
        dimensions: {
          communication: null,
          quality: null,
          timeliness: null,
        },
      },
    });
    expect(item?.counterpartBlind?.memberSince).toEqual(sender.createdAt);
    expect(item?.counterpartBlind).not.toHaveProperty("city");
    expect(item?.counterpartBlind).not.toHaveProperty("region");
    expect(item?.counterpartBlind).not.toHaveProperty("location");
    expect(item?.counterpartBlind).not.toHaveProperty("website");
    expect(item?.counterpartBlind).not.toHaveProperty("description");
    expect(item?.counterpartBlind).not.toHaveProperty("name");
    expect(item?.counterpartBlind).not.toHaveProperty("slug");
    expect(item?.counterpartBlind).not.toHaveProperty("id");
    expect(item?.offer?.title).toBe(targetOffer.title);
    expect(item?.need).toBeNull();

    expectNoSecret(JSON.stringify(item), [
      sender.id,
      sender.name,
      sender.slug,
      "https://segredo.example",
      "Rua Secreta 12, 4000-000 Porto",
      "Descrição secreta que não pode ser revelada.",
      "Contacto Secreto",
      "secreto@example.com",
      requesterNeed.title,
      "Mensagem secreta do remetente.",
    ]);

    const detail = await receiverCaller.intro.get({
      id: introduction.id,
    });

    expect(detail.fromOrganization).toEqual({ id: "", name: "", slug: "" });
    expect(detail.counterpart).toEqual({ id: "", name: "", slug: "" });
    expect(detail.counterpartBlind).toMatchObject({
      sector: "cnc",
      companySize: "small",
      country: "PT",
      certifications: ["ISO 9001", "AS9100"],
    });
    expectNoSecret(JSON.stringify(detail), [
      sender.id,
      sender.name,
      sender.slug,
      "https://segredo.example",
      "Rua Secreta 12, 4000-000 Porto",
      "Descrição secreta que não pode ser revelada.",
      requesterNeed.title,
      "Mensagem secreta do remetente.",
    ]);
  });

  it("não infere país, cidade ou região no perfil cego", async () => {
    const city = "Rua da Localização Exata 42, 3800-000 Aveiro";
    const region = "PT-01";
    const website = "https://localizacao-exata.example";
    const description =
      "Descrição completa que nunca pode aparecer no perfil cego.";
    const sender = await createOrganization("país em falta", {
      name: "Empresa Sem País Lda",
      slug: `empresa-sem-pais-${randomUUID()}`,
      metadata: { sector: "other" },
      profile: { city, region, website, description },
    });
    const receiver = await createOrganization("país em falta recetora");
    const offer = await createOffer({
      organizationId: sender.id,
      title: "Oferta sem país nos metadados",
    });
    const pending = await createIntroductionRecord({
      from: sender,
      to: receiver,
      status: "REQUESTED",
      offerId: offer.id,
    });
    const list = await callerFor(receiver).intro.list({ direction: "inbox" });
    const item = list.find((entry) => entry.id === pending.id);

    expect(item?.counterpartBlind?.country).toBeNull();
    expect(item?.counterpartBlind).not.toHaveProperty("city");
    expect(item?.counterpartBlind).not.toHaveProperty("region");
    expect(item?.counterpartBlind).not.toHaveProperty("location");
    expectNoSecret(JSON.stringify(item), [
      sender.id,
      sender.name,
      sender.slug,
      city,
      region,
      website,
      description,
    ]);
  });

  it("mantém a identidade real do alvo em pedidos enviados", async () => {
    const sender = await createOrganization("enviado remetente", {
      name: "Remetente Conhecido Lda",
    });
    const target = await createOrganization("enviado alvo", {
      name: "Alvo Escolhido S.A.",
      profile: { city: "Lisboa", region: "PT-11" },
    });
    const senderCaller = callerFor(sender);

    const targetOffer = await createOffer({
      organizationId: target.id,
      title: "Oferta escolhida no mercado",
    });
    await createNeed({
      organizationId: sender.id,
      title: "Necessidade do remetente",
    });

    const introduction = await senderCaller.intro.request({
      offerId: targetOffer.id,
      message: "Pedido enviado.",
      acknowledgeTerms: true,
    });

    expect(introduction.direction).toBe("outbox");
    expect(introduction.counterpartBlind).toBeNull();
    expect(introduction.fromOrganization).toMatchObject({
      id: sender.id,
      name: sender.name,
      slug: sender.slug,
    });
    expect(introduction.toOrganization).toMatchObject({
      id: target.id,
      name: target.name,
      slug: target.slug,
    });
    expect(introduction.counterpart).toMatchObject({
      id: target.id,
      name: target.name,
      slug: target.slug,
    });

    const list = await senderCaller.intro.list({ direction: "outbox" });
    const item = list.find((entry) => entry.id === introduction.id);

    expect(item?.counterpartBlind).toBeNull();
    expect(item?.counterpart).toMatchObject({
      id: target.id,
      name: target.name,
      slug: target.slug,
    });

    const detail = await senderCaller.intro.get({
      id: introduction.id,
    });

    expect(detail.counterpartBlind).toBeNull();
    expect(detail.counterpart).toMatchObject({
      id: target.id,
      name: target.name,
      slug: target.slug,
    });
  });

  it("revela ambas as identidades e os contactos depois da aceitação", async () => {
    const sender = await createOrganization("aceite remetente", {
      name: "Fornecedora Revelada Lda",
      slug: `fornecedora-revelada-${randomUUID()}`,
      metadata: {
        contactName: "Rita Fornecedora",
        contactEmail: "rita@example.com",
      },
    });
    const receiver = await createOrganization("aceite recetora", {
      name: "Compradora Revelada S.A.",
      slug: `compradora-revelada-${randomUUID()}`,
      metadata: {
        contactName: "Rui Comprador",
        contactEmail: "rui@example.com",
      },
    });
    const senderCaller = callerFor(sender);
    const receiverCaller = callerFor(receiver);

    const targetOffer = await createOffer({
      organizationId: receiver.id,
      title: "Oferta para aceitar",
    });
    await createNeed({
      organizationId: sender.id,
      title: "Necessidade para aceitar",
    });

    const introduction = await senderCaller.intro.request({
      offerId: targetOffer.id,
      message: "Mensagem para aceitar.",
      acknowledgeTerms: true,
    });

    // O remetente já aprovou ao pedir; não pode aceitar o próprio pedido.
    await expect(
      senderCaller.intro.accept({ id: introduction.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const accepted = await receiverCaller.intro.accept({
      id: introduction.id,
    });

    expect(accepted.status).toBe("ACCEPTED");
    expect(accepted.counterpartBlind).toBeNull();
    expect(accepted.fromOrganization).toMatchObject({
      id: sender.id,
      name: sender.name,
      slug: sender.slug,
    });
    expect(accepted.toOrganization).toMatchObject({
      id: receiver.id,
      name: receiver.name,
      slug: receiver.slug,
    });
    expect(accepted.contactRevealedAt).toBeInstanceOf(Date);

    const receiverView = await receiverCaller.intro.get({
      id: introduction.id,
    });
    const senderView = await senderCaller.intro.get({
      id: introduction.id,
    });

    expect(receiverView.counterpartBlind).toBeNull();
    expect(receiverView.fromOrganization).toMatchObject({
      id: sender.id,
      name: sender.name,
      slug: sender.slug,
    });
    expect(receiverView.contact).toEqual({
      name: "Rita Fornecedora",
      email: "rita@example.com",
      phone: null,
    });
    expect(senderView.counterpartBlind).toBeNull();
    expect(senderView.toOrganization).toMatchObject({
      id: receiver.id,
      name: receiver.name,
      slug: receiver.slug,
    });
    expect(senderView.contact).toEqual({
      name: "Rui Comprador",
      email: "rui@example.com",
      phone: null,
    });
  });

  it("conta apenas introduções aceites nos contactos da plataforma", async () => {
    const sender = await createOrganization("contactos remetente", {
      name: "Empresa com Histórico Lda",
    });
    const viewer = await createOrganization("contactos recetora");
    const acceptedFromOne = await createOrganization("contactos aceite 1");
    const acceptedFromTwo = await createOrganization("contactos aceite 2");
    const acceptedTo = await createOrganization("contactos aceite 3");
    const historyOffer = await createOffer({
      organizationId: sender.id,
      title: "Oferta do histórico de contactos",
    });

    await createIntroductionRecord({
      from: sender,
      to: acceptedFromOne,
      status: "ACCEPTED",
      offerId: historyOffer.id,
    });
    await createIntroductionRecord({
      from: sender,
      to: acceptedFromTwo,
      status: "ACCEPTED",
      offerId: historyOffer.id,
    });
    await createIntroductionRecord({
      from: acceptedTo,
      to: sender,
      status: "ACCEPTED",
      offerId: historyOffer.id,
    });
    await createIntroductionRecord({
      from: sender,
      to: viewer,
      status: "DECLINED",
      offerId: historyOffer.id,
    });
    await createIntroductionRecord({
      from: sender,
      to: viewer,
      status: "REQUESTED",
      offerId: historyOffer.id,
    });
    const pending = await createIntroductionRecord({
      from: sender,
      to: viewer,
      status: "REQUESTED",
      offerId: historyOffer.id,
    });

    const viewerCaller = callerFor(viewer);
    const detail = await viewerCaller.intro.get({ id: pending.id });

    expect(detail.counterpartBlind?.acceptedContactsCount).toBe(3);
  });

  it("publica a reputação apenas a partir do terceiro feedback", async () => {
    const sender = await createOrganization("reputação remetente", {
      name: "Empresa Avaliada Lda",
    });
    const viewer = await createOrganization("reputação recetora");
    const authorOne = await createOrganization("reputação autora 1");
    const authorTwo = await createOrganization("reputação autora 2");
    const authorThree = await createOrganization("reputação autora 3");
    const reputationOffer = await createOffer({
      organizationId: sender.id,
      title: "Oferta avaliada",
    });

    const first = await createIntroductionRecord({
      from: authorOne,
      to: sender,
      status: "ACCEPTED",
      offerId: reputationOffer.id,
    });
    const second = await createIntroductionRecord({
      from: authorTwo,
      to: sender,
      status: "ACCEPTED",
      offerId: reputationOffer.id,
    });
    const third = await createIntroductionRecord({
      from: authorThree,
      to: sender,
      status: "ACCEPTED",
      offerId: reputationOffer.id,
    });
    const pending = await createIntroductionRecord({
      from: sender,
      to: viewer,
      status: "REQUESTED",
      offerId: reputationOffer.id,
    });

    async function addFeedback(args: {
      introductionId: string;
      authorOrganizationId: string;
      overall: number;
      communication?: number;
      quality?: number;
    }) {
      await db.opportunityFeedback.create({
        data: {
          introductionId: args.introductionId,
          authorOrganizationId: args.authorOrganizationId,
          subjectOrganizationId: sender.id,
          overall: args.overall,
          communication: args.communication ?? null,
          quality: args.quality ?? null,
          timeliness: null,
        },
      });
    }

    await addFeedback({
      introductionId: first.id,
      authorOrganizationId: authorOne.id,
      overall: 4,
      communication: 3,
      quality: 5,
    });
    await addFeedback({
      introductionId: second.id,
      authorOrganizationId: authorTwo.id,
      overall: 2,
      quality: 4,
    });

    const viewerCaller = callerFor(viewer);
    const belowThreshold = await viewerCaller.intro.get({ id: pending.id });

    expect(belowThreshold.counterpartBlind?.reputation).toEqual({
      count: 2,
      published: false,
      averageOverall: null,
      dimensions: {
        communication: null,
        quality: null,
        timeliness: null,
      },
    });

    await addFeedback({
      introductionId: third.id,
      authorOrganizationId: authorThree.id,
      overall: 5,
      communication: 5,
    });

    const published = await viewerCaller.intro.get({ id: pending.id });

    expect(published.counterpartBlind?.reputation).toEqual({
      count: 3,
      published: true,
      averageOverall: 3.7,
      dimensions: {
        communication: 4,
        quality: 4.5,
        timeliness: null,
      },
    });
    expect(published.counterpartBlind?.acceptedContactsCount).toBe(3);
  });
});
