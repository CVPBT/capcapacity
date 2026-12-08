import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/server/db/client";
import {
  confirmDeal,
  disputeDeal,
  getDealForAdmin,
  listDealsForAdmin,
  markInvoice,
  reportDeal,
} from "@/server/modules/commissions/service";
import { acceptContract } from "@/server/modules/contracts/service";

const db = getPrisma();
const ADMIN_EMAIL = "commissions-admin@test.local";
const organizationIds: string[] = [];
const userIds: string[] = [];
const categoryIds: string[] = [];
let categoryId: string;
let adminUserId: string;
let originalAdminEmails: string | undefined;

type TestOrganization = {
  id: string;
  userId: string;
  role: string;
  email: string;
};

beforeAll(async () => {
  originalAdminEmails = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = ADMIN_EMAIL;

  adminUserId = randomUUID();
  await db.user.create({
    data: {
      id: adminUserId,
      name: "Back office",
      email: ADMIN_EMAIL,
    },
  });
  userIds.push(adminUserId);

  const category = await db.category.create({
    data: {
      name: "Categoria de comissões",
      slug: `commissions-${randomUUID()}`,
    },
    select: { id: true },
  });
  categoryId = category.id;
  categoryIds.push(category.id);
});

afterAll(async () => {
  await db.dealReport.deleteMany({
    where: {
      OR: [
        { reporterOrganizationId: { in: organizationIds } },
        { counterpartOrganizationId: { in: organizationIds } },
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

  if (originalAdminEmails === undefined) {
    delete process.env.ADMIN_EMAILS;
  } else {
    process.env.ADMIN_EMAILS = originalAdminEmails;
  }
});

async function createOrganization(
  label: string,
  options: { contract?: boolean } = {},
): Promise<TestOrganization> {
  const id = randomUUID();
  const userId = randomUUID();
  const role = "owner";
  const email = `user-${userId}@test.local`;

  await db.user.create({
    data: { id: userId, name: `Utilizador ${label}`, email },
  });
  await db.organization.create({
    data: {
      id,
      name: `Empresa ${label}`,
      slug: `commissions-${label.toLowerCase()}-${randomUUID()}`,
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

  return { id, userId, role, email };
}

async function createIntroduction(args: {
  from: TestOrganization;
  to: TestOrganization;
  status?: "REQUESTED" | "ACCEPTED";
}) {
  const offer = await db.offer.create({
    data: {
      organizationId: args.to.id,
      categoryId,
      title: `Oferta ${randomUUID().slice(0, 8)}`,
      status: "ACTIVE",
    },
    select: { id: true, title: true },
  });
  const need = await db.need.create({
    data: {
      organizationId: args.from.id,
      categoryId,
      title: `Necessidade ${randomUUID().slice(0, 8)}`,
      status: "ACTIVE",
    },
    select: { id: true, title: true },
  });
  const status = args.status ?? "ACCEPTED";
  const introduction = await db.introduction.create({
    data: {
      offerId: offer.id,
      requesterListingId: need.id,
      fromOrganizationId: args.from.id,
      toOrganizationId: args.to.id,
      requestedByUserId: args.from.userId,
      message: "Negócio de teste",
      status,
      contactRevealedAt: status === "ACCEPTED" ? new Date() : null,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });

  return { introduction, offer, need };
}

async function createReport(args: {
  reporter: TestOrganization;
  counterpart: TestOrganization;
  amount?: string;
  currency?: string;
  introduction?: Awaited<ReturnType<typeof createIntroduction>>;
}) {
  const introduction =
    args.introduction ??
    (await createIntroduction({
      from: args.reporter,
      to: args.counterpart,
    }));

  const report = await reportDeal({
    db,
    organizationId: args.reporter.id,
    userId: args.reporter.userId,
    role: args.reporter.role,
    introductionId: introduction.introduction.id,
    amount: args.amount ?? "10000.00",
    currency: args.currency,
    closedAt: new Date("2026-11-30T12:00:00.000Z"),
    notes: "Fechado após visita técnica.",
  });

  return { ...introduction, report };
}

let reporter: TestOrganization;
let counterpart: TestOrganization;
let outsider: TestOrganization;
let withoutContract: TestOrganization;

beforeAll(async () => {
  reporter = await createOrganization("Reporter");
  counterpart = await createOrganization("Counterpart");
  outsider = await createOrganization("Outsider");
  withoutContract = await createOrganization("Sem contrato", {
    contract: false,
  });
});

describe("reporte de negócio fechado", () => {
  it("cria o registo com comissão de 5% e estado REPORTED", async () => {
    const { report, introduction } = await createReport({
      reporter,
      counterpart,
    });

    expect(report.introductionId).toBe(introduction.id);
    expect(report.status).toBe("REPORTED");
    expect(report.invoiceStatus).toBe("PENDING");
    expect(report.reporterOrganizationId).toBe(reporter.id);
    expect(report.counterpartOrganizationId).toBe(counterpart.id);
    expect(report.reporterUserId).toBe(reporter.userId);
    expect(report.amount).toBe("10000.00");
    expect(report.currency).toBe("EUR");
    expect(report.commissionRate).toBe("0.0500");
    expect(report.commissionAmount).toBe("500.00");
    expect(report.notes).toBe("Fechado após visita técnica.");
  });

  it("permite reportar a partir da outra parte e inverte a contraparte", async () => {
    const { report } = await createReport({
      reporter: counterpart,
      counterpart: reporter,
      amount: "8000.00",
    });

    expect(report.reporterOrganizationId).toBe(counterpart.id);
    expect(report.counterpartOrganizationId).toBe(reporter.id);
    expect(report.commissionAmount).toBe("400.00");
  });

  it("aplica o mínimo de 250 EUR, o máximo de 5000 EUR e nunca excede o valor", async () => {
    const minimum = await createReport({
      reporter,
      counterpart,
      amount: "1000.00",
    });
    const maximum = await createReport({
      reporter,
      counterpart,
      amount: "200000.00",
    });
    const cap = await createReport({
      reporter,
      counterpart,
      amount: "100.00",
    });

    expect(minimum.report.commissionAmount).toBe("250.00");
    expect(maximum.report.commissionAmount).toBe("5000.00");
    expect(cap.report.commissionAmount).toBe("100.00");
  });

  it("rejeita um segundo reporte para a mesma introdução", async () => {
    const { introduction } = await createReport({
      reporter,
      counterpart,
    });

    await expect(
      reportDeal({
        db,
        organizationId: reporter.id,
        userId: reporter.userId,
        role: reporter.role,
        introductionId: introduction.id,
        amount: "10000.00",
        closedAt: new Date(),
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "DEAL_REPORT_EXISTS",
    });
  });

  it("esconde introduções de organizações que não são parte", async () => {
    const { introduction } = await createIntroduction({
      from: reporter,
      to: counterpart,
    });

    await expect(
      reportDeal({
        db,
        organizationId: outsider.id,
        userId: outsider.userId,
        role: outsider.role,
        introductionId: introduction.id,
        amount: "10000.00",
        closedAt: new Date(),
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("exige que a introdução esteja aceite", async () => {
    const { introduction } = await createIntroduction({
      from: reporter,
      to: counterpart,
      status: "REQUESTED",
    });

    await expect(
      reportDeal({
        db,
        organizationId: reporter.id,
        userId: reporter.userId,
        role: reporter.role,
        introductionId: introduction.id,
        amount: "10000.00",
        closedAt: new Date(),
      }),
    ).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      message: "INTRODUCTION_NOT_ACCEPTED",
    });
  });

  it("exige contrato ativo para reportar", async () => {
    const { introduction } = await createIntroduction({
      from: withoutContract,
      to: counterpart,
    });

    await expect(
      reportDeal({
        db,
        organizationId: withoutContract.id,
        userId: withoutContract.userId,
        role: withoutContract.role,
        introductionId: introduction.id,
        amount: "10000.00",
        closedAt: new Date(),
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });
  });

  it("rejeita valores inválidos e moedas inválidas", async () => {
    const { introduction } = await createIntroduction({
      from: reporter,
      to: counterpart,
    });

    await expect(
      reportDeal({
        db,
        organizationId: reporter.id,
        userId: reporter.userId,
        role: reporter.role,
        introductionId: introduction.id,
        amount: "0",
        closedAt: new Date(),
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "DEAL_REPORT_INVALID_AMOUNT",
    });

    await expect(
      reportDeal({
        db,
        organizationId: reporter.id,
        userId: reporter.userId,
        role: reporter.role,
        introductionId: introduction.id,
        amount: "10000.00",
        currency: "EURO",
        closedAt: new Date(),
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "DEAL_REPORT_INVALID_CURRENCY",
    });
  });
});

describe("confirmação e disputa", () => {
  it("a contraparte confirma e regista quem confirmou", async () => {
    const { report } = await createReport({ reporter, counterpart });

    const confirmed = await confirmDeal({
      db,
      reportId: report.id,
      organizationId: counterpart.id,
      userId: counterpart.userId,
      role: counterpart.role,
    });

    expect(confirmed.status).toBe("CONFIRMED");
    expect(confirmed.confirmedAt).toBeInstanceOf(Date);
    expect(confirmed.confirmedByUserId).toBe(counterpart.userId);
    expect(confirmed.confirmedByUser?.id).toBe(counterpart.userId);
    expect(confirmed.invoiceStatus).toBe("PENDING");
  });

  it("impede o autor de confirmar o próprio reporte", async () => {
    const { report } = await createReport({ reporter, counterpart });

    await expect(
      confirmDeal({
        db,
        reportId: report.id,
        organizationId: reporter.id,
        userId: reporter.userId,
        role: reporter.role,
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "DEAL_REPORT_REPORTER_CANNOT_CONFIRM",
    });
  });

  it("esconde o reporte de organizações fora do negócio", async () => {
    const { report } = await createReport({ reporter, counterpart });

    await expect(
      confirmDeal({
        db,
        reportId: report.id,
        organizationId: outsider.id,
        userId: outsider.userId,
        role: outsider.role,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("não confirma duas vezes", async () => {
    const { report } = await createReport({ reporter, counterpart });

    await confirmDeal({
      db,
      reportId: report.id,
      organizationId: counterpart.id,
      userId: counterpart.userId,
      role: counterpart.role,
    });

    await expect(
      confirmDeal({
        db,
        reportId: report.id,
        organizationId: counterpart.id,
        userId: counterpart.userId,
        role: counterpart.role,
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "DEAL_REPORT_NOT_REPORTED",
    });
  });

  it("a contraparte pode disputar um reporte ou uma confirmação", async () => {
    const first = await createReport({ reporter, counterpart });
    const disputed = await disputeDeal({
      db,
      reportId: first.report.id,
      organizationId: counterpart.id,
      userId: counterpart.userId,
      role: counterpart.role,
    });

    expect(disputed.status).toBe("DISPUTED");

    const second = await createReport({ reporter, counterpart });
    await confirmDeal({
      db,
      reportId: second.report.id,
      organizationId: counterpart.id,
      userId: counterpart.userId,
      role: counterpart.role,
    });
    const disputedAfterConfirmation = await disputeDeal({
      db,
      reportId: second.report.id,
      organizationId: counterpart.id,
      userId: counterpart.userId,
      role: counterpart.role,
    });

    expect(disputedAfterConfirmation.status).toBe("DISPUTED");
  });

  it("o back office pode confirmar em nome da contraparte", async () => {
    const { report } = await createReport({ reporter, counterpart });

    const confirmed = await confirmDeal({
      db,
      reportId: report.id,
      userId: adminUserId,
      adminEmail: ADMIN_EMAIL,
    });

    expect(confirmed.status).toBe("CONFIRMED");
    expect(confirmed.confirmedByUserId).toBe(adminUserId);
  });
});

describe("back office", () => {
  it("exige a allowlist de administração", async () => {
    await expect(
      listDealsForAdmin({
        db,
        adminEmail: "not-admin@test.local",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "ADMIN_FORBIDDEN",
    });

    await expect(
      getDealForAdmin({
        db,
        adminEmail: "not-admin@test.local",
        reportId: randomUUID(),
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "ADMIN_FORBIDDEN",
    });

    await expect(
      markInvoice({
        db,
        adminUserId,
        adminEmail: "not-admin@test.local",
        reportId: randomUUID(),
        invoiceStatus: "INVOICED",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "ADMIN_FORBIDDEN",
    });
  });

  it("lista e detalha reportes com filtros", async () => {
    const { report } = await createReport({ reporter, counterpart });

    const listed = await listDealsForAdmin({
      db,
      adminEmail: ADMIN_EMAIL,
      status: "REPORTED",
    });
    const detail = await getDealForAdmin({
      db,
      adminEmail: ADMIN_EMAIL,
      reportId: report.id,
    });

    expect(listed.some((item) => item.id === report.id)).toBe(true);
    expect(listed.every((item) => item.status === "REPORTED")).toBe(true);
    expect(detail?.id).toBe(report.id);
    expect(detail?.reporterOrganization.name).toBe("Empresa Reporter");
    expect(detail?.introduction.offer).not.toBeNull();
    expect(detail?.introduction.need).toBeNull();

    const missing = await getDealForAdmin({
      db,
      adminEmail: ADMIN_EMAIL,
      reportId: randomUUID(),
    });

    expect(missing).toBeNull();
  });

  it("fatura apenas negócios confirmados e respeita as transições", async () => {
    const { report } = await createReport({ reporter, counterpart });

    await expect(
      markInvoice({
        db,
        adminUserId,
        adminEmail: ADMIN_EMAIL,
        reportId: report.id,
        invoiceStatus: "INVOICED",
        invoiceNumber: "FT 2026/001",
      }),
    ).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      message: "DEAL_REPORT_NOT_CONFIRMED",
    });

    await confirmDeal({
      db,
      reportId: report.id,
      organizationId: counterpart.id,
      userId: counterpart.userId,
      role: counterpart.role,
    });

    await expect(
      markInvoice({
        db,
        adminUserId,
        adminEmail: ADMIN_EMAIL,
        reportId: report.id,
        invoiceStatus: "INVOICED",
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "DEAL_REPORT_INVOICE_NUMBER_REQUIRED",
    });

    const invoicedAt = new Date("2026-12-01T12:00:00.000Z");
    const invoiced = await markInvoice({
      db,
      adminUserId,
      adminEmail: ADMIN_EMAIL,
      reportId: report.id,
      invoiceStatus: "INVOICED",
      invoiceNumber: "FT 2026/001",
      invoicedAt,
    });

    expect(invoiced.invoiceStatus).toBe("INVOICED");
    expect(invoiced.invoiceNumber).toBe("FT 2026/001");
    expect(invoiced.invoicedAt?.toISOString()).toBe(invoicedAt.toISOString());

    await expect(
      markInvoice({
        db,
        adminUserId,
        adminEmail: ADMIN_EMAIL,
        reportId: report.id,
        invoiceStatus: "INVOICED",
        invoiceNumber: "FT 2026/002",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "DEAL_REPORT_INVALID_INVOICE_TRANSITION",
    });

    await expect(
      markInvoice({
        db,
        adminUserId,
        adminEmail: ADMIN_EMAIL,
        reportId: report.id,
        invoiceStatus: "PAID",
        paidAt: new Date("2026-11-01T12:00:00.000Z"),
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "DEAL_REPORT_INVALID_DATE",
    });

    const paidAt = new Date("2026-12-15T12:00:00.000Z");
    const paid = await markInvoice({
      db,
      adminUserId,
      adminEmail: ADMIN_EMAIL,
      reportId: report.id,
      invoiceStatus: "PAID",
      paidAt,
    });

    expect(paid.invoiceStatus).toBe("PAID");
    expect(paid.paidAt?.toISOString()).toBe(paidAt.toISOString());

    const listed = await listDealsForAdmin({
      db,
      adminEmail: ADMIN_EMAIL,
      invoiceStatus: "PAID",
    });

    expect(listed.some((item) => item.id === report.id)).toBe(true);
    expect(listed.every((item) => item.invoiceStatus === "PAID")).toBe(true);
  });

  it("permite isenção a partir de PENDING e INVOICED", async () => {
    const first = await createReport({ reporter, counterpart });
    await confirmDeal({
      db,
      reportId: first.report.id,
      organizationId: counterpart.id,
      userId: counterpart.userId,
      role: counterpart.role,
    });
    const waived = await markInvoice({
      db,
      adminUserId,
      adminEmail: ADMIN_EMAIL,
      reportId: first.report.id,
      invoiceStatus: "WAIVED",
    });

    expect(waived.invoiceStatus).toBe("WAIVED");

    const second = await createReport({ reporter, counterpart });
    await confirmDeal({
      db,
      reportId: second.report.id,
      organizationId: counterpart.id,
      userId: counterpart.userId,
      role: counterpart.role,
    });
    await markInvoice({
      db,
      adminUserId,
      adminEmail: ADMIN_EMAIL,
      reportId: second.report.id,
      invoiceStatus: "INVOICED",
      invoiceNumber: "FT 2026/003",
    });
    const waivedAfterInvoice = await markInvoice({
      db,
      adminUserId,
      adminEmail: ADMIN_EMAIL,
      reportId: second.report.id,
      invoiceStatus: "WAIVED",
    });

    expect(waivedAfterInvoice.invoiceStatus).toBe("WAIVED");
  });
});

describe("preservação de evidência", () => {
  it("não deixa a eliminação de uma organização apagar o reporte", async () => {
    const isolatedReporter = await createOrganization("Evidência");
    const isolatedCounterpart = await createOrganization("Evidência 2");
    const { report } = await createReport({
      reporter: isolatedReporter,
      counterpart: isolatedCounterpart,
    });

    await expect(
      db.organization.delete({ where: { id: isolatedReporter.id } }),
    ).rejects.toThrow();

    const stored = await db.dealReport.findUnique({
      where: { id: report.id },
      select: { id: true, introductionId: true, status: true },
    });

    expect(stored).not.toBeNull();
    expect(stored?.status).toBe("REPORTED");
  });

  it("não deixa eliminar a introdução que sustenta o reporte", async () => {
    const { report, introduction } = await createReport({
      reporter,
      counterpart,
    });

    await expect(
      db.introduction.delete({ where: { id: introduction.id } }),
    ).rejects.toThrow();

    expect(
      await db.dealReport.findUnique({ where: { id: report.id } }),
    ).not.toBeNull();
  });
});
