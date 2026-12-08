import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "@/server/api/root";
import type { Context } from "@/server/api/trpc";
import { getPrisma } from "@/server/db/client";
import { acceptContract } from "@/server/modules/contracts/service";
import { listIntroductions } from "@/server/modules/deals/intro";
import {
  getCompanyFeedbackSummary,
  getIntroductionFeedbackState,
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
      slug: `feedback-${label.toLowerCase()}-${randomUUID()}`,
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

  return { id, userId, role, name, offerId: offer.id };
}

function createIntroduction(
  from: TestOrganization,
  to: TestOrganization,
  status: "ACCEPTED" | "REQUESTED" = "ACCEPTED",
) {
  return db.introduction.create({
    data: {
      offerId: to.offerId,
      requesterListingId: from.offerId,
      fromOrganizationId: from.id,
      toOrganizationId: to.id,
      requestedByUserId: from.userId,
      status,
      contactRevealedAt: status === "ACCEPTED" ? new Date() : null,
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
    const introduction = await createIntroduction(buyer, supplier);

    await submit(buyer, introduction.id);

    await expect(submit(buyer, introduction.id)).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("rejeita organizações que não são parte da introdução", async () => {
    const buyer = await createOrganization("Parte");
    const supplier = await createOrganization("Outra parte");
    const outsider = await createOrganization("Externa");
    const introduction = await createIntroduction(buyer, supplier);

    await expect(submit(outsider, introduction.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("só aceita feedback de introduções aceites", async () => {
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
    const introduction = await createIntroduction(buyer, supplier);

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

    const first = await createIntroduction(author, subject);
    const second = await createIntroduction(author, subject);
    const third = await createIntroduction(author, subject);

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

  it("expõe submit, pending e companySummary pelo router", async () => {
    const author = await createOrganization("Router autor");
    const subject = await createOrganization("Router sujeito");
    const introduction = await createIntroduction(author, subject);
    const authorCaller = callerFor(author);
    const subjectCaller = callerFor(subject);

    const submitted = await authorCaller.feedback.submit({
      introductionId: introduction.id,
      overall: 5,
      quality: 4,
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
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    const summary = await subjectCaller.feedback.companySummary({
      organizationId: subject.id,
    });

    expect(summary.count).toBe(1);
    expect(summary.published).toBe(false);
  });
});
