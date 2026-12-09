import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "@/server/api/root";
import type { Context } from "@/server/api/trpc";
import { getPrisma } from "@/server/db/client";
import { reportDeal } from "@/server/modules/commissions/service";
import { acceptContract } from "@/server/modules/contracts/service";
import { listIntroductions } from "@/server/modules/deals/intro";
import {
  getCompanyFeedbackSummaries,
  getCompanyFeedbackSummary,
  getFeedbackForAdmin,
  getIntroductionFeedbackState,
  listFeedbackForAdmin,
  listPendingFeedback,
  type SubmitFeedbackInput,
  submitFeedback,
} from "@/server/modules/feedback/service";

const db = getPrisma();
const organizationIds: string[] = [];
const userIds: string[] = [];
let categoryId: string;

type TestOrganization = {
  id: string;
  userId: string;
  role: string;
  name: string;
  slug: string;
  offerId: string;
};

type Caller = ReturnType<typeof appRouter.createCaller>;

function sessionFor(args: { organizationId: string; userId: string }) {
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
  options: { contract?: boolean; role?: string } = {},
): Promise<TestOrganization> {
  const id = randomUUID();
  const userId = randomUUID();
  const name = `Empresa feedback ${label} ${id.slice(0, 6)}`;
  const slug = `feedback-${label.toLowerCase()}-${randomUUID()}`;
  const role = options.role ?? "owner";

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
      name,
      slug,
    },
  });
  await db.member.create({
    data: { id: randomUUID(), organizationId: id, userId, role },
  });

  organizationIds.push(id);
  userIds.push(userId);

  const offer = await db.offer.create({
    data: {
      organizationId: id,
      categoryId,
      title: `Oferta ${label}`,
    },
    select: { id: true },
  });

  if (options.contract !== false) {
    await acceptContract({
      db,
      organizationId: id,
      userId,
      role,
    });
  }

  return { id, userId, role, name, slug, offerId: offer.id };
}

function createIntroduction(
  from: TestOrganization,
  to: TestOrganization,
  status: "ACCEPTED" | "REQUESTED" | "CANCELLED" = "CANCELLED",
) {
  return db.introduction.create({
    data: {
      offerId: to.offerId,
      requesterListingId: from.offerId,
      fromOrganizationId: from.id,
      toOrganizationId: to.id,
      requestedByUserId: from.userId,
      status,
      contactRevealedAt:
        status === "ACCEPTED" || status === "CANCELLED" ? new Date() : null,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
    select: { id: true },
  });
}

async function submit(
  author: TestOrganization,
  introductionId: string,
  input: Partial<SubmitFeedbackInput> = {},
) {
  return submitFeedback({
    db,
    organizationId: author.id,
    userId: author.userId,
    role: author.role,
    introductionId,
    input: {
      overall: 5,
      ...input,
    },
  });
}

beforeAll(async () => {
  const category = await db.category.create({
    data: {
      name: "Categoria de teste do feedback",
      slug: `feedback-test-${randomUUID()}`,
    },
  });

  categoryId = category.id;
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
  await db.opportunityFeedback.deleteMany({
    where: {
      OR: [
        { authorOrganizationId: { in: organizationIds } },
        { subjectOrganizationId: { in: organizationIds } },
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
  await db.organizationContract.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.offer.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.member.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.organization.deleteMany({
    where: { id: { in: organizationIds } },
  });
  await db.user.deleteMany({ where: { id: { in: userIds } } });
  await db.category.deleteMany({ where: { id: categoryId } });
});

describe("feedback pós-contacto", () => {
  it("regista uma avaliação anónima sobre a contraparte", async () => {
    const buyer = await createOrganization("Comprador");
    const supplier = await createOrganization("Fornecedor");
    const introduction = await createIntroduction(buyer, supplier);

    const feedback = await submit(buyer, introduction.id, {
      overall: 4,
      communication: 3,
      quality: 5,
      wouldRecommend: true,
      comment: "  Entrega dentro do prazo.  ",
    });

    expect(feedback.subjectOrganizationId).toBe(supplier.id);
    expect(feedback).not.toHaveProperty("authorOrganizationId");
    expect(feedback).not.toHaveProperty("comment");

    const record = await db.opportunityFeedback.findUniqueOrThrow({
      where: { id: feedback.id },
    });

    expect(record.authorOrganizationId).toBe(buyer.id);
    expect(record.overall).toBe(4);
    expect(record.communication).toBe(3);
    expect(record.quality).toBe(5);
    expect(record.wouldRecommend).toBe(true);
    expect(record.comment).toBe("Entrega dentro do prazo.");

    const state = await getIntroductionFeedbackState(db, buyer.id, [
      introduction.id,
    ]);

    expect(state.get(introduction.id)?.viewerSubmitted).toBe(true);

    const counterpartState = await getIntroductionFeedbackState(
      db,
      supplier.id,
      [introduction.id],
    );

    expect(counterpartState.get(introduction.id)?.viewerSubmitted).toBe(false);

    expect(await listPendingFeedback(db, buyer.id)).toEqual([]);
    expect(await listPendingFeedback(db, supplier.id)).toEqual([
      expect.objectContaining({
        introductionId: introduction.id,
        subjectOrganizationId: buyer.id,
        counterpart: expect.objectContaining({ id: buyer.id }),
        direction: "inbox",
      }),
    ]);

    const listed = await listIntroductions({
      db,
      organizationId: buyer.id,
      direction: "all",
    });
    const listedIntroduction = listed.find(
      (item) => item.id === introduction.id,
    );

    expect(listedIntroduction?.viewerFeedbackSubmitted).toBe(true);

    const supplierListed = await listIntroductions({
      db,
      organizationId: supplier.id,
      direction: "all",
    });

    expect(
      supplierListed.find((item) => item.id === introduction.id)
        ?.viewerFeedbackSubmitted,
    ).toBe(false);
  });

  it("rejeita feedback duplicado da mesma organização", async () => {
    const buyer = await createOrganization("Duplicado");
    const supplier = await createOrganization("Duplicado contraparte");
    const introduction = await createIntroduction(buyer, supplier, "CANCELLED");

    await submit(buyer, introduction.id);

    await expect(submit(buyer, introduction.id)).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("rejeita organizações que não são parte da introdução", async () => {
    const buyer = await createOrganization("Parte");
    const supplier = await createOrganization("Outra parte");
    const outsider = await createOrganization("Externa");
    const introduction = await createIntroduction(buyer, supplier, "CANCELLED");

    await expect(submit(outsider, introduction.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("só aceita feedback depois do fecho do negócio", async () => {
    const buyer = await createOrganization("Pendente");
    const supplier = await createOrganization("Pendente contraparte");
    const pendingIntroduction = await createIntroduction(
      buyer,
      supplier,
      "REQUESTED",
    );

    await expect(submit(buyer, pendingIntroduction.id)).rejects.toMatchObject({
      code: "CONFLICT",
    });

    const acceptedNoReport = await createIntroduction(
      buyer,
      supplier,
      "ACCEPTED",
    );
    await expect(submit(buyer, acceptedNoReport.id)).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("aceita feedback de um negócio com comunicação fechada", async () => {
    const buyer = await createOrganization("Reportado");
    const supplier = await createOrganization("Reportado contraparte");
    const introduction = await createIntroduction(buyer, supplier, "ACCEPTED");

    await reportDeal({
      db,
      organizationId: buyer.id,
      userId: buyer.userId,
      role: buyer.role,
      introductionId: introduction.id,
      amount: "1000.00",
      closedAt: new Date(),
    });

    const feedback = await submit(supplier, introduction.id, { overall: 5 });

    expect(feedback.subjectOrganizationId).toBe(buyer.id);
  });

  it("exige contrato ativo para submeter", async () => {
    const author = await createOrganization("Sem contrato", {
      contract: false,
    });
    const subject = await createOrganization("Com contrato");
    const introduction = await createIntroduction(author, subject);

    await expect(submit(author, introduction.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });
  });

  it("valida classificações entre 1 e 5", async () => {
    const buyer = await createOrganization("Validação");
    const supplier = await createOrganization("Validação contraparte");
    const introduction = await createIntroduction(buyer, supplier, "CANCELLED");

    await expect(
      submit(buyer, introduction.id, { overall: 0 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      submit(buyer, introduction.id, { overall: 6 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      submit(buyer, introduction.id, { overall: 4.5 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      submit(buyer, introduction.id, { overall: 4, quality: 0 }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("publica o agregado apenas a partir de 3 avaliações e não expõe autores", async () => {
    const author = await createOrganization("Autor anónimo");
    const subject = await createOrganization("Sujeito público");

    const first = await createIntroduction(author, subject, "CANCELLED");
    const second = await createIntroduction(author, subject, "CANCELLED");
    const third = await createIntroduction(author, subject, "CANCELLED");

    await submit(author, first.id, {
      overall: 4,
      communication: 3,
      quality: 5,
      comment: "Comentário privado um.",
    });
    await submit(author, second.id, {
      overall: 2,
      quality: 4,
      comment: "Comentário privado dois.",
    });

    const unpublished = await getCompanyFeedbackSummary(db, subject.id);

    expect(unpublished).toEqual({
      organizationId: subject.id,
      count: 2,
      published: false,
      averageOverall: null,
      dimensions: {
        communication: null,
        quality: null,
        timeliness: null,
      },
    });

    await submit(author, third.id, {
      overall: 5,
      communication: 5,
      comment: "Comentário privado três.",
    });

    const published = await getCompanyFeedbackSummary(db, subject.id);

    expect(published).toMatchObject({
      count: 3,
      published: true,
      averageOverall: 3.7,
      dimensions: {
        communication: 4,
        quality: 4.5,
        timeliness: null,
      },
    });

    const serialized = JSON.stringify(published);

    expect(serialized).not.toContain(author.id);
    expect(serialized).not.toContain(author.name);
    expect(serialized).not.toContain(author.userId);
    expect(serialized).not.toContain("Comentário privado");
    expect(published).not.toHaveProperty("comment");
    expect(published).not.toHaveProperty("reviews");
  });

  it("agrega reputações em lote por organização sem N+1", async () => {
    const author = await createOrganization("Lote autor");
    const quiet = await createOrganization("Lote sem feedback");
    const below = await createOrganization("Lote abaixo do limite");
    const above = await createOrganization("Lote publicado");

    const belowFirst = await createIntroduction(author, below);
    const belowSecond = await createIntroduction(author, below);
    await submit(author, belowFirst.id, { overall: 2 });
    await submit(author, belowSecond.id, { overall: 3 });

    const aboveIntroductions = await Promise.all([
      createIntroduction(author, above),
      createIntroduction(author, above),
      createIntroduction(author, above),
    ]);
    await submit(author, aboveIntroductions[0].id, { overall: 4 });
    await submit(author, aboveIntroductions[1].id, { overall: 5 });
    await submit(author, aboveIntroductions[2].id, { overall: 3 });

    const empty = await getCompanyFeedbackSummaries(db, []);

    expect(empty.size).toBe(0);

    const summaries = await getCompanyFeedbackSummaries(db, [
      quiet.id,
      below.id,
      above.id,
      below.id,
    ]);

    expect(summaries.size).toBe(3);
    expect(summaries.get(quiet.id)).toEqual({
      organizationId: quiet.id,
      count: 0,
      published: false,
      averageOverall: null,
      dimensions: {
        communication: null,
        quality: null,
        timeliness: null,
      },
    });
    expect(summaries.get(below.id)).toMatchObject({
      organizationId: below.id,
      count: 2,
      published: false,
      averageOverall: null,
      dimensions: {
        communication: null,
        quality: null,
        timeliness: null,
      },
    });
    expect(summaries.get(above.id)).toMatchObject({
      organizationId: above.id,
      count: 3,
      published: true,
      averageOverall: 4,
    });
  });

  it("expõe submit, pending e companySummary pelo router", async () => {
    const author = await createOrganization("Router autor");
    const subject = await createOrganization("Router sujeito");
    const introduction = await createIntroduction(author, subject);
    const authorCaller = callerFor(author);
    const subjectCaller = callerFor(subject);

    const submitted = await authorCaller.feedback.submit({
      introductionId: introduction.id,
      overall: 5,
      communication: 4,
      quality: 4,
      timeliness: 4,
      wouldRecommend: true,
    });

    expect(submitted.subjectOrganizationId).toBe(subject.id);
    expect(await authorCaller.feedback.pending()).toEqual([]);
    expect(await subjectCaller.feedback.pending()).toEqual([
      expect.objectContaining({ introductionId: introduction.id }),
    ]);

    await expect(
      authorCaller.feedback.submit({
        introductionId: introduction.id,
        overall: 5,
        communication: 4,
        quality: 4,
        timeliness: 4,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    const summary = await subjectCaller.feedback.companySummary({
      organizationId: subject.id,
    });

    expect(summary.count).toBe(1);
    expect(summary.published).toBe(false);
  });

  it("expõe a visão privada sem revelar distribuição abaixo do limite", async () => {
    const author = await createOrganization("Visão autor");
    const subject = await createOrganization("Visão sujeito");
    const introduction = await createIntroduction(author, subject);
    const authorCaller = callerFor(author);
    const subjectCaller = callerFor(subject);

    await submit(author, introduction.id, {
      overall: 4,
      quality: 5,
      comment: "Comentário do próprio autor",
    });

    const authorView = await authorCaller.feedback.ownOverview();

    expect(authorView.summary).toMatchObject({
      count: 0,
      published: false,
      averageOverall: null,
    });
    expect(authorView.distribution.every((entry) => entry.count === 0)).toBe(
      true,
    );
    expect(authorView.authored).toHaveLength(1);
    expect(authorView.authored[0]).toMatchObject({
      overall: 4,
      quality: 5,
      comment: "Comentário do próprio autor",
      subject: { id: subject.id, name: subject.name, slug: subject.slug },
    });

    const subjectView = await subjectCaller.feedback.ownOverview();

    expect(subjectView.summary).toMatchObject({
      count: 1,
      published: false,
      averageOverall: null,
    });
    expect(subjectView.distribution.every((entry) => entry.count === 0)).toBe(
      true,
    );
    expect(subjectView.authored).toEqual([]);
  });
});

describe("feedback na área de administração", () => {
  it("lista autor, sujeito, classificações e comentário privado", async () => {
    const token = randomUUID().slice(0, 8);
    const author = await createOrganization(`Admin autor ${token}`);
    const subject = await createOrganization(`Admin sujeito ${token}`);
    const introduction = await createIntroduction(author, subject);

    await submit(author, introduction.id, {
      overall: 4,
      communication: 3,
      quality: 5,
      timeliness: 2,
      wouldRecommend: true,
      comment: "  Comentário privado para moderação.  ",
    });

    const page = await listFeedbackForAdmin(db, { organization: token });

    expect(page).toMatchObject({ total: 1, page: 1, pageCount: 1 });
    expect(page.items).toHaveLength(1);

    const item = page.items[0];

    expect(item).toBeDefined();

    if (!item) {
      throw new Error("Feedback de teste não foi listado.");
    }

    expect(item).toMatchObject({
      introductionId: introduction.id,
      overall: 4,
      communication: 3,
      quality: 5,
      timeliness: 2,
      wouldRecommend: true,
      comment: "Comentário privado para moderação.",
      authorOrganization: {
        id: author.id,
        name: author.name,
        slug: author.slug,
      },
      subjectOrganization: {
        id: subject.id,
        name: subject.name,
        slug: subject.slug,
      },
    });
    expect(item.createdAt).toBeInstanceOf(Date);

    expect(await getFeedbackForAdmin(db, item.id)).toEqual(item);
    expect(await getFeedbackForAdmin(db, randomUUID())).toBeNull();
  });

  it("filtra por organização (autor ou sujeito), classificação e pagina", async () => {
    const token = randomUUID().slice(0, 8);
    const author = await createOrganization(`Filtro autor ${token}`);
    const subjectA = await createOrganization(`Filtro sujeito alfa ${token}`);
    const subjectB = await createOrganization(`Filtro sujeito beta ${token}`);
    const [first, second, third] = await Promise.all([
      createIntroduction(author, subjectA),
      createIntroduction(author, subjectA),
      createIntroduction(author, subjectB),
    ]);

    await submit(author, first.id, { overall: 5, comment: "Nota cinco" });
    await submit(author, second.id, { overall: 2, comment: "Nota dois alfa" });
    await submit(author, third.id, { overall: 2, comment: "Nota dois beta" });

    const byAuthor = await listFeedbackForAdmin(db, {
      organization: author.name,
    });

    expect(byAuthor.total).toBe(3);

    const bySubjectSlug = await listFeedbackForAdmin(db, {
      organization: subjectB.slug,
    });

    expect(bySubjectSlug.total).toBe(1);
    expect(bySubjectSlug.items[0]?.subjectOrganization.id).toBe(subjectB.id);

    const twos = await listFeedbackForAdmin(db, {
      organization: token,
      rating: 2,
    });

    expect(twos.total).toBe(2);
    expect(twos.items.every((entry) => entry.overall === 2)).toBe(true);

    const fives = await listFeedbackForAdmin(db, {
      organization: token,
      rating: 5,
    });

    expect(fives.total).toBe(1);
    expect(fives.items[0]?.comment).toBe("Nota cinco");

    const firstPage = await listFeedbackForAdmin(db, {
      organization: token,
      page: 1,
      pageSize: 2,
    });

    expect(firstPage).toMatchObject({ total: 3, page: 1, pageCount: 2 });
    expect(firstPage.items).toHaveLength(2);

    const secondPage = await listFeedbackForAdmin(db, {
      organization: token,
      page: 2,
      pageSize: 2,
    });

    expect(secondPage).toMatchObject({ total: 3, page: 2, pageCount: 2 });
    expect(secondPage.items).toHaveLength(1);
    expect(firstPage.items.map((entry) => entry.id)).not.toContain(
      secondPage.items[0]?.id,
    );

    const beyondLastPage = await listFeedbackForAdmin(db, {
      organization: token,
      page: 99,
      pageSize: 2,
    });

    expect(beyondLastPage.page).toBe(2);
  });

  it("não expõe metadados de contacto na listagem de administração", async () => {
    const token = randomUUID().slice(0, 8);
    const author = await createOrganization(`Privacidade autor ${token}`);
    const subject = await createOrganization(`Privacidade sujeito ${token}`);
    const introduction = await createIntroduction(author, subject);

    await submit(author, introduction.id, {
      overall: 3,
      comment: "Visível apenas na moderação",
    });

    const page = await listFeedbackForAdmin(db, { organization: token });
    const item = page.items[0];

    expect(item).toBeDefined();

    if (!item) {
      throw new Error("Feedback de teste não foi listado.");
    }

    expect(Object.keys(item).sort()).toEqual(
      [
        "authorOrganization",
        "comment",
        "communication",
        "createdAt",
        "id",
        "introductionId",
        "overall",
        "quality",
        "subjectOrganization",
        "timeliness",
        "wouldRecommend",
      ].sort(),
    );
    expect(Object.keys(item.authorOrganization).sort()).toEqual([
      "id",
      "name",
      "slug",
    ]);
    expect(Object.keys(item.subjectOrganization).sort()).toEqual([
      "id",
      "name",
      "slug",
    ]);

    const serialized = JSON.stringify(page);

    expect(serialized).not.toContain(`user-${author.userId}@test.local`);
    expect(serialized).not.toContain(`user-${subject.userId}@test.local`);
    expect(serialized).not.toContain(author.userId);
    expect(serialized).not.toContain(subject.userId);
    expect(serialized).not.toContain("Utilizador");
  });

  it("mantém o agregado público anónimo, sem autor nem comentário", async () => {
    const token = randomUUID().slice(0, 8);
    const subject = await createOrganization(`Resumo sujeito ${token}`);
    const authors = await Promise.all([
      createOrganization(`Resumo autor um ${token}`),
      createOrganization(`Resumo autor dois ${token}`),
      createOrganization(`Resumo autor três ${token}`),
    ]);
    const comments = [
      `Segredo um ${token}`,
      `Segredo dois ${token}`,
      `Segredo três ${token}`,
    ];

    for (let index = 0; index < authors.length; index += 1) {
      const author = authors[index];
      const introduction = await createIntroduction(author, subject);

      await submit(author, introduction.id, {
        overall: 5,
        comment: comments[index],
      });
    }

    const summary = await getCompanyFeedbackSummary(db, subject.id);

    expect(Object.keys(summary).sort()).toEqual(
      [
        "averageOverall",
        "count",
        "dimensions",
        "organizationId",
        "published",
      ].sort(),
    );
    expect(summary).toMatchObject({
      organizationId: subject.id,
      count: 3,
      published: true,
      averageOverall: 5,
    });

    const serialized = JSON.stringify(summary);

    for (const author of authors) {
      expect(serialized).not.toContain(author.id);
      expect(serialized).not.toContain(author.name);
      expect(serialized).not.toContain(author.userId);
    }

    for (const comment of comments) {
      expect(serialized).not.toContain(comment);
    }

    expect(summary).not.toHaveProperty("authorOrganization");
    expect(summary).not.toHaveProperty("comment");
  });
});
