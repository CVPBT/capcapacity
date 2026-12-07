import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "@/server/api/root";
import type { Context } from "@/server/api/trpc";
import { getPrisma } from "@/server/db/client";
import { MANAGED_DEALS_TERMS_VERSION } from "@/server/modules/deals/terms";
import { listMatches } from "@/server/modules/matching/service";
import { resetRateLimit } from "@/server/platform/rate-limit";

const db = getPrisma();
const organizationIds: string[] = [];
let categoryId: string;

const ADMIN_EMAIL = "admin-deals-fase1@test.local";
const originalAdminEmails = process.env.ADMIN_EMAILS;
const originalManagedDeals = process.env.MANAGED_DEALS_ENABLED;

const TERMS = {
  acceptTerms: true,
  termsVersion: MANAGED_DEALS_TERMS_VERSION,
} as const;

type Caller = ReturnType<typeof appRouter.createCaller>;

type TestOrganization = {
  id: string;
  contact: { name: string; email: string; phone: string };
};

function sessionFor(args: {
  organizationId: string | null;
  userId: string;
  email: string;
}) {
  return {
    session: {
      id: `session-${args.userId}`,
      activeOrganizationId: args.organizationId,
    },
    user: {
      id: args.userId,
      email: args.email,
      name: "Utilizador de teste",
      emailVerified: true,
      locale: "pt",
    },
  } as unknown as Context["session"];
}

function buildContext(args: {
  organizationId: string | null;
  role?: string;
  userId: string;
  email: string;
}): Context {
  return {
    db,
    session: sessionFor(args),
    headers: new Headers(),
    locale: "pt",
    activeOrganizationId: args.organizationId,
    membership: args.organizationId
      ? { id: `member-${args.userId}`, role: args.role ?? "owner" }
      : null,
  };
}

function callerFor(organization: TestOrganization, role = "owner"): Caller {
  return appRouter.createCaller(
    buildContext({
      organizationId: organization.id,
      role,
      userId: `user-${organization.id}`,
      email: `user-${organization.id}@test.local`,
    }),
  );
}

function adminCaller(): Caller {
  return appRouter.createCaller(
    buildContext({
      organizationId: null,
      userId: "admin-deals-fase1",
      email: ADMIN_EMAIL,
    }),
  );
}

async function createOrganization(label: string): Promise<TestOrganization> {
  const id = randomUUID();
  const contact = {
    name: `Contacto ${label}`,
    email: `contacto-${label.toLowerCase()}-${id.slice(0, 8)}@example.com`,
    phone: `91000${id.slice(0, 4)}`,
  };

  await db.organization.create({
    data: {
      id,
      name: `Empresa ${label}`,
      slug: `empresa-${label.toLowerCase()}-${randomUUID()}`,
      metadata: JSON.stringify({
        contactName: contact.name,
        contactEmail: contact.email,
        contactPhone: contact.phone,
      }),
    },
  });

  organizationIds.push(id);
  return { id, contact };
}

async function createOffer(organization: TestOrganization, title: string) {
  return db.offer.create({
    data: {
      organizationId: organization.id,
      categoryId,
      title,
      attributes: { capacity: 100 },
      status: "ACTIVE",
    },
  });
}

async function createNeed(organization: TestOrganization, title: string) {
  return db.need.create({
    data: {
      organizationId: organization.id,
      categoryId,
      title,
      attributes: { capacity: 100 },
      status: "ACTIVE",
    },
  });
}

async function requestIntroduction(
  caller: Caller,
  input: { offerId?: string; needId?: string; message?: string },
) {
  return caller.intro.request({ ...TERMS, ...input });
}

async function acceptIntroduction(caller: Caller, id: string) {
  return caller.intro.accept({ id, ...TERMS });
}

async function acceptDealTerms(caller: Caller, dealId: string) {
  return caller.deal.acceptTerms({ dealId, ...TERMS });
}

async function acceptedIntroduction(args: {
  buyer: TestOrganization;
  supplier: TestOrganization;
  offerId: string;
}) {
  const buyer = callerFor(args.buyer);
  const supplier = callerFor(args.supplier);

  const introduction = await requestIntroduction(buyer, {
    offerId: args.offerId,
    message: "Temos interesse na capacidade disponível.",
  });

  const accepted = await acceptIntroduction(supplier, introduction.id);

  return { buyer, supplier, introduction, accepted };
}

beforeAll(async () => {
  process.env.ADMIN_EMAILS = ADMIN_EMAIL;
  process.env.MANAGED_DEALS_ENABLED = "true";

  const category = await db.category.create({
    data: {
      name: "Categoria de teste dos deals",
      slug: `deals-test-${randomUUID()}`,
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
  });

  categoryId = category.id;
});

afterAll(async () => {
  const deals = await db.deal.findMany({
    where: {
      OR: [
        { buyerOrganizationId: { in: organizationIds } },
        { supplierOrganizationId: { in: organizationIds } },
      ],
    },
    select: { id: true },
  });
  const dealIds = deals.map((deal) => deal.id);

  await db.commissionInvoice.deleteMany({
    where: { dealId: { in: dealIds } },
  });
  await db.dealEvent.deleteMany({ where: { dealId: { in: dealIds } } });
  await db.review.deleteMany({
    where: {
      OR: [
        { authorOrganizationId: { in: organizationIds } },
        { subjectOrganizationId: { in: organizationIds } },
      ],
    },
  });
  await db.milestone.deleteMany({ where: { dealId: { in: dealIds } } });
  await db.deal.deleteMany({ where: { id: { in: dealIds } } });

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
  await db.organization.deleteMany({
    where: { id: { in: organizationIds } },
  });
  await db.category.deleteMany({ where: { id: categoryId } });

  if (originalAdminEmails === undefined) {
    delete process.env.ADMIN_EMAILS;
  } else {
    process.env.ADMIN_EMAILS = originalAdminEmails;
  }

  if (originalManagedDeals === undefined) {
    delete process.env.MANAGED_DEALS_ENABLED;
  } else {
    process.env.MANAGED_DEALS_ENABLED = originalManagedDeals;
  }
});

describe("introduções e contactos", () => {
  it("esconde a mensagem e só revela contactos depois de ambas as aceitações", async () => {
    const buyer = await createOrganization("Comprador");
    const supplier = await createOrganization("Fornecedor");
    const otherSupplier = await createOrganization("Outro Fornecedor");
    const outsider = await createOrganization("Externo");
    const offer = await createOffer(supplier, "Oferta de capacidade");
    const otherOffer = await createOffer(otherSupplier, "Oferta alternativa");
    const need = await createNeed(buyer, "Necessidade de capacidade");

    const buyerCaller = callerFor(buyer);
    const supplierCaller = callerFor(supplier);
    const outsiderCaller = callerFor(outsider);
    const leakedEmail = "leak-before-accept@example.com";

    const introduction = await requestIntroduction(buyerCaller, {
      offerId: offer.id,
      message: `O meu email é ${leakedEmail}.`,
    });

    expect(introduction.status).toBe("REQUESTED");
    expect(introduction.fromTermsAcceptedAt).toBeInstanceOf(Date);
    expect(introduction.fromTermsVersion).toBe(MANAGED_DEALS_TERMS_VERSION);
    expect(introduction.toTermsAcceptedAt).toBeNull();
    expect(introduction.toTermsVersion).toBeNull();
    expect(introduction.contactRevealedAt).toBeNull();
    expect(introduction.message).toBeNull();
    expect(introduction.messageHidden).toBe(true);

    const beforeBuyer = await buyerCaller.intro.get({ id: introduction.id });
    const beforeSupplier = await supplierCaller.intro.get({
      id: introduction.id,
    });

    expect(beforeBuyer.contact).toBeNull();
    expect(beforeBuyer.message).toBeNull();
    expect(beforeSupplier.contact).toBeNull();
    expect(beforeSupplier.message).toBeNull();

    const outbox = await buyerCaller.intro.list({ direction: "outbox" });
    const inbox = await supplierCaller.intro.list({ direction: "inbox" });

    expect(outbox[0]).not.toHaveProperty("contact");
    expect(inbox[0]).not.toHaveProperty("contact");
    expect(outbox[0]?.message).toBeNull();
    expect(inbox[0]?.message).toBeNull();
    expect(JSON.stringify([...outbox, ...inbox])).not.toContain(leakedEmail);
    expect(JSON.stringify([...outbox, ...inbox])).not.toContain(
      buyer.contact.email,
    );
    expect(JSON.stringify([...outbox, ...inbox])).not.toContain(
      supplier.contact.email,
    );

    // Nem uma organização terceira consegue ler/aceitar/recusar.
    await expect(
      outsiderCaller.intro.get({ id: introduction.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      acceptIntroduction(outsiderCaller, introduction.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      outsiderCaller.intro.decline({ id: introduction.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    // Cada parte confirma os seus termos. O pedido já registou a aceitação de
    // quem pede, por isso esta chamada mantém a introdução pendente.
    const senderAcceptance = await acceptIntroduction(
      buyerCaller,
      introduction.id,
    );

    expect(senderAcceptance.status).toBe("REQUESTED");
    expect(senderAcceptance).not.toHaveProperty("contact");
    expect(senderAcceptance.toTermsAcceptedAt).toBeNull();

    const accepted = await acceptIntroduction(supplierCaller, introduction.id);

    expect(accepted.status).toBe("ACCEPTED");
    expect(accepted.fromTermsAcceptedAt).toBeInstanceOf(Date);
    expect(accepted.toTermsAcceptedAt).toBeInstanceOf(Date);
    expect(accepted.toTermsVersion).toBe(MANAGED_DEALS_TERMS_VERSION);
    expect(accepted.contactRevealedAt).toBeInstanceOf(Date);
    // A resposta de accept não transporta contacto: o cliente pede intro.get.
    expect(accepted).not.toHaveProperty("contact");

    const afterBuyer = await buyerCaller.intro.get({ id: introduction.id });
    const afterSupplier = await supplierCaller.intro.get({
      id: introduction.id,
    });

    expect(afterBuyer.contact).toEqual(supplier.contact);
    expect(afterBuyer.message).toBe(`O meu email é ${leakedEmail}.`);
    expect(afterBuyer.messageHidden).toBe(false);
    expect(afterSupplier.contact).toEqual(buyer.contact);

    // Transições repetidas são rejeitadas.
    await expect(
      acceptIntroduction(supplierCaller, introduction.id),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      supplierCaller.intro.decline({ id: introduction.id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    // Gate sticky: mesmo com a flag desligada, o par com introdução não volta
    // a expor contacto; um par sem introdução mantém o comportamento legado.
    process.env.MANAGED_DEALS_ENABLED = "false";

    try {
      const legacyMatches = await listMatches({
        db,
        organizationId: buyer.id,
        scope: "needs",
      });
      const gatedPair = legacyMatches.find(
        (match) => match.offerId === offer.id,
      );
      const openPair = legacyMatches.find(
        (match) => match.offerId === otherOffer.id,
      );

      expect(gatedPair?.contact).toBeNull();
      expect(openPair?.contact).toEqual(otherSupplier.contact);
      expect(gatedPair?.counterpart.organization).not.toHaveProperty(
        "metadata",
      );
    } finally {
      process.env.MANAGED_DEALS_ENABLED = "true";
    }

    // Com a flag ligada todos os pares ficam sem contacto.
    const managedMatches = await listMatches({
      db,
      organizationId: buyer.id,
      scope: "needs",
    });

    expect(
      managedMatches.find((match) => match.offerId === otherOffer.id)?.contact,
    ).toBeNull();
    // A listagem de necessidade foi usada para validar o match.
    expect(need.id).toBeTruthy();
  });

  it("exige match, termos explícitos e impede duplicados ativos", async () => {
    const buyer = await createOrganization("Sem Match");
    const supplier = await createOrganization("Fornecedor Sem Match");
    const offer = await createOffer(supplier, "Oferta sem match");

    const buyerCaller = callerFor(buyer);
    const supplierCaller = callerFor(supplier);

    // Sem listagem ativa do requerente não há correspondência válida.
    await expect(
      requestIntroduction(buyerCaller, { offerId: offer.id }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    // Sem aceitação explícita dos termos o router recusa antes do serviço.
    await expect(
      buyerCaller.intro.request({ offerId: offer.id } as never),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await createNeed(buyer, "Necessidade sem match");

    await expect(
      buyerCaller.intro.request({
        offerId: offer.id,
        acceptTerms: true,
        termsVersion: "versao-antiga",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const viewerCaller = callerFor(buyer, "viewer");

    await expect(
      requestIntroduction(viewerCaller, { offerId: offer.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const introduction = await requestIntroduction(buyerCaller, {
      offerId: offer.id,
    });

    // Mesmo par/direção.
    await expect(
      requestIntroduction(buyerCaller, { offerId: offer.id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    // Direção oposta para o mesmo par de listagens também é duplicada.
    const buyerNeed = await db.need.findFirstOrThrow({
      where: { organizationId: buyer.id },
      select: { id: true },
    });

    await expect(
      requestIntroduction(supplierCaller, { needId: buyerNeed.id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    await expect(
      acceptIntroduction(callerFor(supplier, "viewer"), introduction.id),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const declined = await supplierCaller.intro.decline({
      id: introduction.id,
    });

    expect(declined.status).toBe("DECLINED");
    expect(declined.contactRevealedAt).toBeNull();

    // Mesmo recusada, a introdução mantém o gate de contacto do par.
    process.env.MANAGED_DEALS_ENABLED = "false";

    try {
      const matches = await listMatches({
        db,
        organizationId: buyer.id,
        scope: "needs",
      });

      expect(
        matches.find((match) => match.offerId === offer.id)?.contact,
      ).toBeNull();
    } finally {
      process.env.MANAGED_DEALS_ENABLED = "true";
    }

    // Recusar liberta a chave ativa, permitindo um novo pedido.
    const retry = await requestIntroduction(buyerCaller, { offerId: offer.id });

    expect(retry.id).not.toBe(introduction.id);
  });

  it("limita pedidos por par de organizações", async () => {
    const buyer = await createOrganization("Rate Buyer");
    const supplier = await createOrganization("Rate Supplier");
    const offer = await createOffer(supplier, "Oferta limitada");

    await createNeed(buyer, "Necessidade limitada");

    const buyerCaller = callerFor(buyer);
    const supplierCaller = callerFor(supplier);

    resetRateLimit();

    for (let index = 0; index < 5; index += 1) {
      const introduction = await requestIntroduction(buyerCaller, {
        offerId: offer.id,
      });

      await supplierCaller.intro.decline({ id: introduction.id });
    }

    await expect(
      requestIntroduction(buyerCaller, { offerId: offer.id }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });

  it("desliga novos pedidos e deals, mantendo leituras e contactos já revelados", async () => {
    const buyer = await createOrganization("Flag Buyer");
    const supplier = await createOrganization("Flag Supplier");
    const offer = await createOffer(supplier, "Oferta com flag");

    await createNeed(buyer, "Necessidade com flag");

    const { buyer: buyerCaller, introduction } = await acceptedIntroduction({
      buyer,
      supplier,
      offerId: offer.id,
    });

    const deal = await buyerCaller.deal.create({
      introductionId: introduction.id,
      title: "Negócio com flag",
      amount: "1000",
      ...TERMS,
    });

    process.env.MANAGED_DEALS_ENABLED = "false";

    try {
      await expect(
        requestIntroduction(buyerCaller, { offerId: offer.id }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      await expect(
        buyerCaller.deal.create({
          introductionId: introduction.id,
          title: "Negócio bloqueado pela flag",
          amount: "1000",
          ...TERMS,
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      const introWhileDisabled = await buyerCaller.intro.get({
        id: introduction.id,
      });
      const dealWhileDisabled = await buyerCaller.deal.get({ id: deal.id });

      // Leituras continuam a funcionar, mas a flag desligada não devolve
      // contacto (fail closed).
      expect(introWhileDisabled.contact).toBeNull();
      expect(dealWhileDisabled.contact).toBeNull();
    } finally {
      process.env.MANAGED_DEALS_ENABLED = "true";
    }
  });
});

describe("negócios geridos", () => {
  it("exige termos bilaterais, valida milestones e só permite reviews após conclusão", async () => {
    const buyer = await createOrganization("Buyer Deal");
    const supplier = await createOrganization("Supplier Deal");
    const outsider = await createOrganization("Outsider Deal");
    const offer = await createOffer(supplier, "Oferta do negócio");

    await createNeed(buyer, "Necessidade do negócio");

    const {
      buyer: buyerCaller,
      supplier: supplierCaller,
      introduction,
    } = await acceptedIntroduction({
      buyer,
      supplier,
      offerId: offer.id,
    });

    const outsiderCaller = callerFor(outsider);

    await expect(
      outsiderCaller.deal.create({
        introductionId: introduction.id,
        title: "Tentativa externa",
        amount: "1000",
        ...TERMS,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    await expect(
      buyerCaller.deal.create({
        introductionId: introduction.id,
        title: "Milestones desalinhados",
        amount: "10000",
        milestones: [{ title: "Parcela", amount: "9000" }],
        ...TERMS,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const deal = await buyerCaller.deal.create({
      introductionId: introduction.id,
      title: "Fornecimento de capacidade",
      scope: "Entrega faseada com aceitação por milestone.",
      amount: "10000",
      currency: "EUR",
      milestones: [
        {
          title: "Entrega inicial",
          amount: "6000",
          acceptanceCriteria: "Capacidade disponível e documentada.",
        },
        {
          title: "Instalação final",
          amount: "4000",
          acceptanceCriteria: "Operação validada pelo comprador.",
        },
      ],
      ...TERMS,
    });

    // O criador aceita os termos do deal, mas o negócio começa em DRAFT e só
    // avança quando a contraparte também aceitar.
    expect(deal.status).toBe("DRAFT");
    expect(deal.amount).toBe("10000.00");
    expect(deal.commissionRate).toBe("0.0500");
    expect(deal.commissionAmount).toBe("500.00");
    expect(deal.myRole).toBe("buyer");
    expect(deal.milestones).toHaveLength(2);
    expect(deal.contact).toEqual(supplier.contact);
    expect(deal.termsVersion).toBe(MANAGED_DEALS_TERMS_VERSION);
    expect(deal.buyerTermsAcceptedAt).toBeInstanceOf(Date);
    expect(deal.supplierTermsAcceptedAt).toBeNull();
    expect(deal.termsAcceptedAt).toBeNull();
    expect(deal.events.map((event) => event.type)).toEqual(
      expect.arrayContaining(["DEAL_CREATED", "CONTACT_REVEALED"]),
    );

    const supplierDeal = await supplierCaller.deal.get({ id: deal.id });

    expect(supplierDeal.myRole).toBe("supplier");
    expect(supplierDeal.contact).toEqual(buyer.contact);

    await expect(
      outsiderCaller.deal.get({ id: deal.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(outsiderCaller.deal.list()).resolves.toEqual([]);

    const buyerList = await buyerCaller.deal.list({ role: "buyer" });

    expect(buyerList[0]).not.toHaveProperty("contact");
    expect(JSON.stringify(buyerList)).not.toContain(supplier.contact.email);

    const supplierList = await supplierCaller.deal.list({ role: "supplier" });

    expect(supplierList.map((item) => item.id)).toContain(deal.id);
    expect(supplierList[0]?.myRole).toBe("supplier");

    const [firstMilestone, secondMilestone] = deal.milestones;

    if (!firstMilestone || !secondMilestone) {
      throw new Error("O deal de teste devia ter dois milestones.");
    }

    // O deal ainda não está em curso: milestones e pagamentos falham.
    await expect(
      supplierCaller.deal.updateMilestone({
        dealId: deal.id,
        milestoneId: firstMilestone.id,
        action: "submit",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    await expect(
      adminCaller().admin.deals.markPayment({
        dealId: deal.id,
        milestoneId: firstMilestone.id,
        action: "received",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    await expect(
      supplierCaller.deal.acceptTerms({
        dealId: deal.id,
        acceptTerms: true,
        termsVersion: "versao-antiga",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const termsAccepted = await acceptDealTerms(supplierCaller, deal.id);

    expect(termsAccepted.status).toBe("TERMS_ACCEPTED");
    expect(termsAccepted.buyerTermsAcceptedAt).toBeInstanceOf(Date);
    expect(termsAccepted.supplierTermsAcceptedAt).toBeInstanceOf(Date);
    expect(termsAccepted.termsAcceptedAt).toBeInstanceOf(Date);

    // Repetir a aceitação do criador é idempotente.
    const repeated = await acceptDealTerms(buyerCaller, deal.id);

    expect(repeated.status).toBe("TERMS_ACCEPTED");

    // Admin: listar/ler sem contacto e marcar pagamentos.
    await expect(callerFor(buyer).admin.deals.list()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    const adminList = await adminCaller().admin.deals.list();

    expect(adminList.map((item) => item.id)).toContain(deal.id);
    expect(adminList[0]).not.toHaveProperty("contact");

    const adminDetail = await adminCaller().admin.deals.get({ id: deal.id });

    expect(adminDetail.contact).toBeNull();
    expect(JSON.stringify(adminDetail)).not.toContain(supplier.contact.email);
    expect(JSON.stringify(adminDetail)).not.toContain(buyer.contact.email);

    // Só o fornecedor submete e só o comprador aceita.
    await expect(
      buyerCaller.deal.updateMilestone({
        dealId: deal.id,
        milestoneId: firstMilestone.id,
        action: "submit",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      outsiderCaller.deal.updateMilestone({
        dealId: deal.id,
        milestoneId: firstMilestone.id,
        action: "submit",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    await expect(
      callerFor(supplier, "viewer").deal.updateMilestone({
        dealId: deal.id,
        milestoneId: firstMilestone.id,
        action: "submit",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Pagamentos são operação de plataforma. O milestone é financiado antes
    // de o fornecedor o poder submeter (PENDING -> FUNDED -> SUBMITTED).
    await expect(
      buyerCaller.deal.markPayment({
        dealId: deal.id,
        milestoneId: firstMilestone.id,
        action: "received",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      buyerCaller.admin.deals.markPayment({
        dealId: deal.id,
        milestoneId: firstMilestone.id,
        action: "received",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const afterReceived = await adminCaller().admin.deals.markPayment({
      dealId: deal.id,
      milestoneId: firstMilestone.id,
      action: "received",
    });

    expect(
      afterReceived.milestones.find(
        (milestone) => milestone.id === firstMilestone.id,
      )?.status,
    ).toBe("FUNDED");
    expect(afterReceived.status).toBe("IN_PROGRESS");

    await expect(
      adminCaller().admin.deals.markPayment({
        dealId: deal.id,
        milestoneId: firstMilestone.id,
        action: "received",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    const submittedFirst = await supplierCaller.deal.updateMilestone({
      dealId: deal.id,
      milestoneId: firstMilestone.id,
      action: "submit",
    });

    expect(submittedFirst.status).toBe("SUBMITTED");
    expect(submittedFirst.dealStatus).toBe("IN_PROGRESS");

    const acceptedFirst = await buyerCaller.deal.updateMilestone({
      dealId: deal.id,
      milestoneId: firstMilestone.id,
      action: "accept",
    });

    expect(acceptedFirst.status).toBe("ACCEPTED");
    expect(acceptedFirst.dealStatus).toBe("IN_PROGRESS");

    await expect(
      buyerCaller.deal.updateMilestone({
        dealId: deal.id,
        milestoneId: firstMilestone.id,
        action: "accept",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    await adminCaller().admin.deals.markPayment({
      dealId: deal.id,
      milestoneId: secondMilestone.id,
      action: "received",
    });

    await supplierCaller.deal.updateMilestone({
      dealId: deal.id,
      milestoneId: secondMilestone.id,
      status: "SUBMITTED",
    });

    const acceptedSecond = await buyerCaller.deal.updateMilestone({
      dealId: deal.id,
      milestoneId: secondMilestone.id,
      action: "accept",
    });

    expect(acceptedSecond.dealStatus).toBe("ACCEPTED");

    // Review só depois de COMPLETED.
    await expect(
      buyerCaller.review.create({
        dealId: deal.id,
        rating: 5,
        comment: "Ainda não concluído.",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    const afterFirstRelease = await adminCaller().admin.deals.markPayment({
      dealId: deal.id,
      milestoneId: firstMilestone.id,
      action: "released",
    });

    expect(afterFirstRelease.status).toBe("ACCEPTED");
    expect(afterFirstRelease.commissionInvoices).toHaveLength(0);

    const completed = await adminCaller().admin.deals.markPayment({
      dealId: deal.id,
      milestoneId: secondMilestone.id,
      action: "released",
    });

    expect(completed.status).toBe("COMPLETED");
    expect(completed.completedAt).toBeInstanceOf(Date);
    expect(completed.commissionInvoices).toHaveLength(1);
    expect(completed.commissionInvoices[0]?.amount).toBe("500.00");
    expect(completed.commissionInvoices[0]?.status).toBe("INVOICED");
    expect(completed.milestones.every((m) => m.status === "RELEASED")).toBe(
      true,
    );

    const buyerReview = await buyerCaller.review.create({
      dealId: deal.id,
      rating: 5,
      comment: "Fornecedor cumpridor.",
    });

    expect(buyerReview.role).toBe("BUYER");
    expect(buyerReview.publishedAt).toBeInstanceOf(Date);

    await expect(
      buyerCaller.review.create({
        dealId: deal.id,
        rating: 4,
        comment: "Duplicado.",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    await expect(
      outsiderCaller.review.create({
        dealId: deal.id,
        rating: 5,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    const supplierReview = await supplierCaller.review.create({
      dealId: deal.id,
      rating: 5,
      comment: "Comprador claro.",
    });

    expect(supplierReview.role).toBe("SUPPLIER");

    const eventTypes = completed.events.map((event) => event.type);

    expect(eventTypes).toEqual(
      expect.arrayContaining([
        "TERMS_ACCEPTED_BY_PARTY",
        "TERMS_ACCEPTED",
        "MILESTONE_STATUS_CHANGED",
        "PAYMENT_RECEIVED",
        "PAYMENT_RELEASED",
        "COMMISSION_INVOICED",
      ]),
    );

    // Nenhum evento de auditoria contém contactos.
    const events = await db.dealEvent.findMany({ where: { dealId: deal.id } });
    const serializedEvents = JSON.stringify(events);

    expect(serializedEvents).not.toContain(buyer.contact.email);
    expect(serializedEvents).not.toContain(buyer.contact.phone);
    expect(serializedEvents).not.toContain(supplier.contact.email);
    expect(serializedEvents).not.toContain(supplier.contact.phone);

    // Retenção: eventos/faturas/reviews bloqueiam a remoção do negócio e da
    // organização em cascata.
    await expect(db.deal.delete({ where: { id: deal.id } })).rejects.toThrow();
    await expect(
      db.organization.delete({ where: { id: buyer.id } }),
    ).rejects.toThrow();
  });

  it("não cria deal antes de a introdução estar aceite", async () => {
    const buyer = await createOrganization("Buyer Pendente");
    const supplier = await createOrganization("Supplier Pendente");
    const offer = await createOffer(supplier, "Oferta pendente");

    await createNeed(buyer, "Necessidade pendente");

    const buyerCaller = callerFor(buyer);
    const introduction = await requestIntroduction(buyerCaller, {
      offerId: offer.id,
    });

    await expect(
      buyerCaller.deal.create({
        introductionId: introduction.id,
        title: "Negócio cedo demais",
        amount: "5000",
        ...TERMS,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("deriva comprador e fornecedor a partir de uma necessidade", async () => {
    const buyer = await createOrganization("Buyer Necessidade");
    const supplier = await createOrganization("Supplier Necessidade");
    const need = await createNeed(buyer, "Necessidade de serviços");
    await createOffer(supplier, "Oferta de serviços");

    const supplierCaller = callerFor(supplier);
    const buyerCaller = callerFor(buyer);

    const introduction = await requestIntroduction(supplierCaller, {
      needId: need.id,
      message: "Podemos prestar o serviço.",
    });

    await acceptIntroduction(buyerCaller, introduction.id);

    const deal = await supplierCaller.deal.create({
      introId: introduction.id,
      title: "Prestação de serviços",
      amount: "8000",
      ...TERMS,
    });

    expect(deal.status).toBe("DRAFT");
    expect(deal.myRole).toBe("supplier");
    expect(deal.supplierTermsAcceptedAt).toBeInstanceOf(Date);
    expect(deal.buyerTermsAcceptedAt).toBeNull();
    expect(deal.buyerOrganization.id).toBe(buyer.id);
    expect(deal.supplierOrganization.id).toBe(supplier.id);
    expect(deal.commissionAmount).toBe("400.00");

    const accepted = await acceptDealTerms(buyerCaller, deal.id);

    expect(accepted.status).toBe("TERMS_ACCEPTED");
  });
});
