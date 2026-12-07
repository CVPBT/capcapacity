import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "@/server/api/root";
import type { Context } from "@/server/api/trpc";
import { getPrisma } from "@/server/db/client";
import { listMatches } from "@/server/modules/matching/service";

const db = getPrisma();
const organizationIds: string[] = [];
let categoryId: string;

const ADMIN_EMAIL = "admin-deals-fase1@test.local";
const originalAdminEmails = process.env.ADMIN_EMAILS;
const originalManagedDeals = process.env.MANAGED_DEALS_ENABLED;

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

function callerFor(organization: TestOrganization, role = "owner") {
  return appRouter.createCaller(
    buildContext({
      organizationId: organization.id,
      role,
      userId: `user-${organization.id}`,
      email: `user-${organization.id}@test.local`,
    }),
  );
}

function adminCaller() {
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

async function acceptedIntroduction(args: {
  buyer: TestOrganization;
  supplier: TestOrganization;
  offerId: string;
}) {
  const buyer = callerFor(args.buyer);
  const supplier = callerFor(args.supplier);

  const introduction = await buyer.intro.request({
    offerId: args.offerId,
    message: "Temos interesse na capacidade disponível.",
  });

  const accepted = await supplier.intro.accept({ id: introduction.id });

  return { buyer, supplier, introduction, accepted };
}

beforeAll(async () => {
  process.env.ADMIN_EMAILS = ADMIN_EMAIL;
  // O teste liga/desliga a flag explicitamente; o comportamento base é o
  // legado (contactos devolvidos pelo matching).
  delete process.env.MANAGED_DEALS_ENABLED;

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
  await db.deal.deleteMany({
    where: {
      OR: [
        { buyerOrganizationId: { in: organizationIds } },
        { supplierOrganizationId: { in: organizationIds } },
      ],
    },
  });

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
  it("só revela contactos depois de ambas as organizações aceitarem", async () => {
    const buyer = await createOrganization("Comprador");
    const supplier = await createOrganization("Fornecedor");
    const outsider = await createOrganization("Externo");
    const offer = await createOffer(supplier, "Oferta de capacidade");
    await createNeed(buyer, "Necessidade de capacidade");

    const buyerCaller = callerFor(buyer);
    const supplierCaller = callerFor(supplier);
    const outsiderCaller = callerFor(outsider);

    const introduction = await buyerCaller.intro.request({
      offerId: offer.id,
      message: "Pedido de introdução.",
    });

    expect(introduction.status).toBe("REQUESTED");
    expect(introduction.fromTermsAcceptedAt).toBeInstanceOf(Date);
    expect(introduction.toTermsAcceptedAt).toBeNull();
    expect(introduction.contactRevealedAt).toBeNull();

    const beforeBuyer = await buyerCaller.intro.get({ id: introduction.id });
    const beforeSupplier = await supplierCaller.intro.get({
      id: introduction.id,
    });

    expect(beforeBuyer.contact).toBeNull();
    expect(beforeSupplier.contact).toBeNull();

    const outbox = await buyerCaller.intro.list({ direction: "outbox" });
    const inbox = await supplierCaller.intro.list({ direction: "inbox" });

    expect(outbox[0]).not.toHaveProperty("contact");
    expect(inbox[0]).not.toHaveProperty("contact");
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
      outsiderCaller.intro.accept({ id: introduction.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      outsiderCaller.intro.decline({ id: introduction.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    // Cada parte pode confirmar os seus termos. O pedido já registou a
    // aceitação de quem pede, por isso esta chamada mantém a introdução
    // pendente e continua sem revelar contactos.
    const senderAcceptance = await buyerCaller.intro.accept({
      id: introduction.id,
    });

    expect(senderAcceptance.status).toBe("REQUESTED");
    expect(senderAcceptance.contact).toBeNull();
    expect(senderAcceptance.toTermsAcceptedAt).toBeNull();

    const accepted = await supplierCaller.intro.accept({
      id: introduction.id,
    });

    expect(accepted.status).toBe("ACCEPTED");
    expect(accepted.fromTermsAcceptedAt).toBeInstanceOf(Date);
    expect(accepted.toTermsAcceptedAt).toBeInstanceOf(Date);
    expect(accepted.contactRevealedAt).toBeInstanceOf(Date);
    expect(accepted.contact).toEqual(buyer.contact);

    const afterBuyer = await buyerCaller.intro.get({ id: introduction.id });

    expect(afterBuyer.contact).toEqual(supplier.contact);

    // Transições repetidas são rejeitadas.
    await expect(
      supplierCaller.intro.accept({ id: introduction.id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      supplierCaller.intro.decline({ id: introduction.id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    // Matching: com a flag ligada o par continua visível, mas sem contacto.
    process.env.MANAGED_DEALS_ENABLED = "true";

    try {
      const matches = await listMatches({
        db,
        organizationId: buyer.id,
        scope: "needs",
      });
      const pair = matches.find((match) => match.offerId === offer.id);

      expect(pair).toBeDefined();
      expect(pair?.contact).toBeNull();
      expect(pair?.counterpart.organization).not.toHaveProperty("metadata");
    } finally {
      delete process.env.MANAGED_DEALS_ENABLED;
    }

    // Com a flag desligada o comportamento atual mantém-se.
    const legacyMatches = await listMatches({
      db,
      organizationId: buyer.id,
      scope: "needs",
    });
    const legacyPair = legacyMatches.find(
      (match) => match.offerId === offer.id,
    );

    expect(legacyPair?.contact).toEqual(supplier.contact);
  });

  it("rejeita pedidos de viewers e pedidos sem publicação ativa", async () => {
    const buyer = await createOrganization("Viewer");
    const supplier = await createOrganization("Fornecedor Viewer");
    const offer = await createOffer(supplier, "Oferta para viewer");

    const viewerCaller = callerFor(buyer, "viewer");

    await expect(
      viewerCaller.intro.request({ offerId: offer.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const ownerCaller = callerFor(buyer);
    const introduction = await ownerCaller.intro.request({ offerId: offer.id });

    const supplierViewer = callerFor(supplier, "viewer");

    await expect(
      supplierViewer.intro.accept({ id: introduction.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const declined = await callerFor(supplier).intro.decline({
      id: introduction.id,
    });

    expect(declined.status).toBe("DECLINED");
    expect(declined.contactRevealedAt).toBeNull();

    await expect(
      callerFor(supplier).intro.accept({ id: introduction.id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("negócios geridos", () => {
  it("executa o fluxo completo com comissão, pagamentos e reviews", async () => {
    const buyer = await createOrganization("Buyer Deal");
    const supplier = await createOrganization("Supplier Deal");
    const outsider = await createOrganization("Outsider Deal");
    const offer = await createOffer(supplier, "Oferta do negócio");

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
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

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
    });

    expect(deal.status).toBe("TERMS_ACCEPTED");
    expect(deal.amount).toBe("10000.00");
    expect(deal.commissionRate).toBe("0.0500");
    expect(deal.commissionAmount).toBe("500.00");
    expect(deal.myRole).toBe("buyer");
    expect(deal.milestones).toHaveLength(2);
    expect(deal.contact).toEqual(supplier.contact);
    expect(deal.events.map((event) => event.type)).toEqual(
      expect.arrayContaining([
        "DEAL_CREATED",
        "TERMS_ACCEPTED",
        "CONTACT_REVEALED",
      ]),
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

    // A review ainda não é permitida antes da aceitação.
    await expect(
      buyerCaller.review.create({
        dealId: deal.id,
        rating: 5,
        comment: "Cedo demais.",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    // Pagamentos são operação de plataforma. O milestone é financiado antes
    // de o fornecedor o poder submeter (PENDING -> FUNDED -> SUBMITTED).
    await expect(
      buyerCaller.deal.markPayment({
        dealId: deal.id,
        milestoneId: firstMilestone.id,
        action: "received",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const afterReceived = await adminCaller().deal.markPayment({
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
      adminCaller().deal.markPayment({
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

    // Aceitar duas vezes o mesmo milestone é inválido.
    await expect(
      buyerCaller.deal.updateMilestone({
        dealId: deal.id,
        milestoneId: firstMilestone.id,
        action: "accept",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    await adminCaller().deal.markPayment({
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

    const buyerReview = await buyerCaller.review.create({
      dealId: deal.id,
      rating: 5,
      comment: "Fornecedor cumpridor.",
    });

    expect(buyerReview.role).toBe("BUYER");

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

    const afterFirstRelease = await adminCaller().deal.markPayment({
      dealId: deal.id,
      milestoneId: firstMilestone.id,
      action: "released",
    });

    expect(afterFirstRelease.status).toBe("ACCEPTED");
    expect(afterFirstRelease.commissionInvoices).toHaveLength(0);

    const completed = await adminCaller().deal.markPayment({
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

    const eventTypes = completed.events.map((event) => event.type);

    expect(eventTypes).toEqual(
      expect.arrayContaining([
        "MILESTONE_STATUS_CHANGED",
        "PAYMENT_RECEIVED",
        "PAYMENT_RELEASED",
        "COMMISSION_INVOICED",
        "REVIEW_CREATED",
      ]),
    );

    // Nenhum evento de auditoria contém contactos.
    const events = await db.dealEvent.findMany({ where: { dealId: deal.id } });
    const serializedEvents = JSON.stringify(events);

    expect(serializedEvents).not.toContain(buyer.contact.email);
    expect(serializedEvents).not.toContain(buyer.contact.phone);
    expect(serializedEvents).not.toContain(supplier.contact.email);
    expect(serializedEvents).not.toContain(supplier.contact.phone);
  });

  it("não cria deal antes de a introdução estar aceite", async () => {
    const buyer = await createOrganization("Buyer Pendente");
    const supplier = await createOrganization("Supplier Pendente");
    const offer = await createOffer(supplier, "Oferta pendente");
    const buyerCaller = callerFor(buyer);

    const introduction = await buyerCaller.intro.request({ offerId: offer.id });

    await expect(
      buyerCaller.deal.create({
        introductionId: introduction.id,
        title: "Negócio cedo demais",
        amount: "5000",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("deriva comprador e fornecedor a partir de uma necessidade", async () => {
    const buyer = await createOrganization("Buyer Necessidade");
    const supplier = await createOrganization("Supplier Necessidade");
    const need = await createNeed(buyer, "Necessidade de serviços");
    const supplierCaller = callerFor(supplier);
    const buyerCaller = callerFor(buyer);

    const introduction = await supplierCaller.intro.request({
      needId: need.id,
      message: "Podemos prestar o serviço.",
    });

    await buyerCaller.intro.accept({ id: introduction.id });

    const deal = await supplierCaller.deal.create({
      introId: introduction.id,
      title: "Prestação de serviços",
      amount: "8000",
    });

    expect(deal.myRole).toBe("supplier");
    expect(deal.buyerOrganization.id).toBe(buyer.id);
    expect(deal.supplierOrganization.id).toBe(supplier.id);
    expect(deal.commissionAmount).toBe("400.00");
  });
});
