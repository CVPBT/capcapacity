import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "@/server/api/root";
import type { Context } from "@/server/api/trpc";
import { getPrisma } from "@/server/db/client";

const ADMIN_EMAIL = "admin-ws4@test.local";
const OTHER_ADMIN_EMAIL = "second-admin-ws4@test.local";

function buildContext(overrides: Partial<Context> = {}): Context {
  return {
    db: getPrisma(),
    session: null,
    headers: new Headers(),
    locale: "pt",
    activeOrganizationId: null,
    membership: null,
    ...overrides,
  };
}

function sessionFor(email: string, id: string) {
  return {
    session: { id: `session-${id}`, activeOrganizationId: null },
    user: {
      id,
      email,
      name: "Administrador de teste",
      emailVerified: true,
      locale: "pt",
    },
  } as unknown as Context["session"];
}

const adminSession = sessionFor(ADMIN_EMAIL, "admin-ws4");
const normalSession = sessionFor("normal-ws4@test.local", "normal-ws4");

function adminCaller() {
  return appRouter.createCaller(buildContext({ session: adminSession }));
}

let originalAdminEmails: string | undefined;

beforeAll(() => {
  originalAdminEmails = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = `${ADMIN_EMAIL}, ${OTHER_ADMIN_EMAIL.toUpperCase()}`;
});

afterAll(async () => {
  if (originalAdminEmails === undefined) {
    delete process.env.ADMIN_EMAILS;
  } else {
    process.env.ADMIN_EMAILS = originalAdminEmails;
  }
});

describe("autorização de administração (D1)", () => {
  it("nega procedimentos de admin sem sessão", async () => {
    const caller = appRouter.createCaller(buildContext());

    await expect(caller.admin.overview()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(caller.admin.categories.list()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(
      caller.admin.moderation.list({ kind: "OFFER" }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("devolve FORBIDDEN a um utilizador autenticado fora da allowlist", async () => {
    const caller = appRouter.createCaller(
      buildContext({ session: normalSession }),
    );

    await expect(caller.admin.overview()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(caller.admin.categories.list()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      caller.admin.moderation.list({ kind: "OFFER" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      caller.admin.moderation.archive({
        kind: "OFFER",
        entityId: randomUUID(),
        reason: "Tentativa sem permissão",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("permite administradores da allowlist (normalizada)", async () => {
    const caller = adminCaller();
    const overview = await caller.admin.overview();

    expect(overview.organizations).toBeGreaterThanOrEqual(0);
    expect(overview.offers).toBeGreaterThanOrEqual(0);

    const categories = await caller.admin.categories.list();
    expect(Array.isArray(categories)).toBe(true);
  });
});

describe("CRUD de categorias e atributos (D3)", () => {
  it("cria, edita e elimina sem duplicar slugs nem chaves", async () => {
    const db = getPrisma();
    const caller = adminCaller();
    const suffix = randomUUID().slice(0, 8);
    const slug = `categoria-teste-${suffix}`;

    const category = await caller.admin.categories.create({
      name: "Categoria de teste",
      slug,
      description: "Criada no teste de integração.",
    });

    expect(category.slug).toBe(slug);

    await expect(
      caller.admin.categories.create({
        name: "Categoria duplicada",
        slug,
        description: null,
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "CATEGORY_SLUG_EXISTS",
    });

    const attribute = await caller.admin.categories.createAttribute({
      categoryId: category.id,
      name: "Capacidade mensal",
      key: "Monthly Capacity",
      dataType: "INTEGER",
      unit: "unidades",
      isRequired: true,
      isFilterable: true,
      validationRules: { min: 1, max: 1000 },
    });

    expect(attribute.key).toBe("monthlyCapacity");
    expect(attribute.validationRules).toEqual({ min: 1, max: 1000 });

    await expect(
      caller.admin.categories.createAttribute({
        categoryId: category.id,
        name: "Chave duplicada",
        key: "monthly_capacity",
        dataType: "INTEGER",
        unit: null,
        isRequired: false,
        isFilterable: false,
        validationRules: null,
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "ATTRIBUTE_KEY_EXISTS",
    });

    await expect(
      caller.admin.categories.createAttribute({
        categoryId: category.id,
        name: "Regras inválidas",
        key: "invalidRules",
        dataType: "INTEGER",
        unit: null,
        isRequired: false,
        isFilterable: false,
        validationRules: { min: 10, max: 1 },
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const updatedAttribute = await caller.admin.categories.updateAttribute({
      categoryId: category.id,
      attributeId: attribute.id,
      name: "Capacidade disponível",
      key: "availableCapacity",
      dataType: "NUMBER",
      unit: "unidades/mês",
      isRequired: false,
      isFilterable: true,
      validationRules: { min: 0 },
    });

    expect(updatedAttribute.key).toBe("availableCapacity");
    expect(updatedAttribute.dataType).toBe("NUMBER");

    const updatedCategory = await caller.admin.categories.update({
      categoryId: category.id,
      name: "Categoria de teste editada",
      slug: `${slug}-editada`,
      description: null,
    });

    expect(updatedCategory.slug).toBe(`${slug}-editada`);

    await caller.admin.categories.removeAttribute({
      categoryId: category.id,
      attributeId: attribute.id,
    });

    const organization = await db.organization.create({
      data: {
        id: randomUUID(),
        name: "Empresa de teste",
        slug: `empresa-teste-${suffix}`,
      },
    });

    await db.offer.create({
      data: {
        organizationId: organization.id,
        categoryId: category.id,
        title: "Oferta de teste",
        attributes: {},
        status: "ACTIVE",
      },
    });

    await expect(
      caller.admin.categories.remove({ categoryId: category.id }),
    ).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      message: "CATEGORY_HAS_LISTINGS",
    });

    await db.organization.delete({ where: { id: organization.id } });

    const removed = await caller.admin.categories.remove({
      categoryId: category.id,
    });
    expect(removed.id).toBe(category.id);
  });
});

describe("integridade de atributos do catálogo (D3)", () => {
  it("bloqueia rename/delete com dados e sincroniza showWhen", async () => {
    const db = getPrisma();
    const caller = adminCaller();
    const suffix = randomUUID().slice(0, 8);
    const originalKey = `chaveOriginal${suffix}`;
    const intermediateKey = `chaveIntermedia${suffix}`;
    const finalKey = `chaveFinal${suffix}`;

    const attributeFields = (name: string, key: string) => ({
      name,
      key,
      dataType: "STRING" as const,
      unit: null,
      isRequired: false,
      isFilterable: false,
      validationRules: null,
    });

    const category = await caller.admin.categories.create({
      name: `Categoria de integridade ${suffix}`,
      slug: `integridade-${suffix}`,
      description: null,
    });

    let organizationId: string | null = null;

    try {
      const attribute = await caller.admin.categories.createAttribute({
        categoryId: category.id,
        ...attributeFields("Atributo principal", originalKey),
      });

      const organization = await db.organization.create({
        data: {
          id: randomUUID(),
          name: `Empresa de integridade ${suffix}`,
          slug: `integ-empresa-${suffix}`,
        },
      });
      organizationId = organization.id;

      const offer = await db.offer.create({
        data: {
          organizationId: organization.id,
          categoryId: category.id,
          title: `Oferta com dados ${suffix}`,
          attributes: { [originalKey]: "valor guardado" },
          status: "ACTIVE",
        },
      });

      await expect(
        caller.admin.categories.updateAttribute({
          categoryId: category.id,
          attributeId: attribute.id,
          ...attributeFields("Atributo principal", intermediateKey),
        }),
      ).rejects.toMatchObject({
        code: "PRECONDITION_FAILED",
        message: "ATTRIBUTE_KEY_IN_USE",
      });

      await expect(
        caller.admin.categories.removeAttribute({
          categoryId: category.id,
          attributeId: attribute.id,
        }),
      ).rejects.toMatchObject({
        code: "PRECONDITION_FAILED",
        message: "ATTRIBUTE_HAS_DATA",
      });

      await db.offer.delete({ where: { id: offer.id } });

      // Valores vazios (array vazio) não contam como dados guardados.
      await db.need.create({
        data: {
          organizationId: organization.id,
          categoryId: category.id,
          title: `Necessidade sem dados úteis ${suffix}`,
          attributes: { [originalKey]: [] },
          status: "DRAFT",
        },
      });

      const renamed = await caller.admin.categories.updateAttribute({
        categoryId: category.id,
        attributeId: attribute.id,
        ...attributeFields("Atributo principal", intermediateKey),
      });

      expect(renamed.key).toBe(intermediateKey);

      const dependent = await caller.admin.categories.createAttribute({
        categoryId: category.id,
        ...attributeFields("Atributo dependente", `dependente${suffix}`),
        showWhen: { key: intermediateKey, equals: "sim" },
      });

      const renamedAgain = await caller.admin.categories.updateAttribute({
        categoryId: category.id,
        attributeId: attribute.id,
        ...attributeFields("Atributo principal", finalKey),
      });

      expect(renamedAgain.key).toBe(finalKey);

      const refreshedDependent = await db.attributeDefinition.findUnique({
        where: { id: dependent.id },
        select: { showWhen: true },
      });

      expect(refreshedDependent?.showWhen).toEqual({
        key: finalKey,
        equals: "sim",
      });

      await expect(
        caller.admin.categories.removeAttribute({
          categoryId: category.id,
          attributeId: attribute.id,
        }),
      ).rejects.toMatchObject({
        code: "PRECONDITION_FAILED",
        message: "ATTRIBUTE_REFERENCED_BY_VISIBILITY",
      });

      const detached = await caller.admin.categories.updateAttribute({
        categoryId: category.id,
        attributeId: dependent.id,
        ...attributeFields("Atributo dependente", dependent.key),
        showWhen: null,
      });

      expect(detached.showWhen).toBeNull();

      const removed = await caller.admin.categories.removeAttribute({
        categoryId: category.id,
        attributeId: attribute.id,
      });

      expect(removed.id).toBe(attribute.id);
    } finally {
      await db.offer.deleteMany({ where: { categoryId: category.id } });
      await db.need.deleteMany({ where: { categoryId: category.id } });

      if (organizationId) {
        await db.organization.deleteMany({ where: { id: organizationId } });
      }

      await db.category.deleteMany({ where: { id: category.id } });
    }
  });
});

describe("moderação auditável (D4)", () => {
  it("arquiva com motivo, é idempotente e não duplica auditoria", async () => {
    const db = getPrisma();
    const caller = adminCaller();
    const suffix = randomUUID().slice(0, 8);

    const category = await db.category.create({
      data: {
        name: "Categoria de moderação",
        slug: `moderacao-${suffix}`,
      },
    });

    const organization = await db.organization.create({
      data: {
        id: randomUUID(),
        name: "Empresa de moderação",
        slug: `moderacao-empresa-${suffix}`,
      },
    });

    const offer = await db.offer.create({
      data: {
        organizationId: organization.id,
        categoryId: category.id,
        title: `Oferta a moderar ${suffix}`,
        attributes: {},
        status: "ACTIVE",
      },
    });

    const need = await db.need.create({
      data: {
        organizationId: organization.id,
        categoryId: category.id,
        title: `Necessidade a moderar ${suffix}`,
        attributes: {},
        status: "ACTIVE",
      },
    });

    const first = await caller.admin.moderation.archive({
      kind: "OFFER",
      entityId: offer.id,
      reason: "Conteúdo enganoso",
    });

    expect(first.alreadyArchived).toBe(false);
    expect(first.action.reason).toBe("Conteúdo enganoso");
    expect(first.action.adminEmail).toBe(ADMIN_EMAIL);

    const second = await caller.admin.moderation.archive({
      kind: "OFFER",
      entityId: offer.id,
      reason: "Segundo pedido, não deve duplicar",
    });

    expect(second.alreadyArchived).toBe(true);
    expect(second.action.id).toBe(first.action.id);
    expect(second.action.reason).toBe("Conteúdo enganoso");

    const auditCount = await db.moderationAction.count({
      where: { entityKind: "OFFER", entityId: offer.id },
    });
    expect(auditCount).toBe(1);

    const archivedOffer = await db.offer.findUnique({
      where: { id: offer.id },
      select: { status: true },
    });
    expect(archivedOffer?.status).toBe("ARCHIVED");

    const archivedNeed = await caller.admin.moderation.archive({
      kind: "NEED",
      entityId: need.id,
      reason: "Pedido duplicado de capacidade",
    });
    expect(archivedNeed.action.entityKind).toBe("NEED");

    const listed = await caller.admin.moderation.list({
      kind: "OFFER",
      query: suffix,
      limit: 10,
    });
    expect(listed.some((item) => item.id === offer.id)).toBe(true);
    expect(listed.find((item) => item.id === offer.id)?.status).toBe(
      "ARCHIVED",
    );

    const history = await caller.admin.moderation.history({
      kind: "OFFER",
      entityId: offer.id,
    });
    expect(history).toHaveLength(1);
    expect(history[0]?.reason).toBe("Conteúdo enganoso");

    await expect(
      caller.admin.moderation.archive({
        kind: "OFFER",
        entityId: offer.id,
        reason: "  ",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      caller.admin.moderation.archive({
        kind: "OFFER",
        entityId: randomUUID(),
        reason: "Entidade inexistente",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    await db.moderationAction.deleteMany({
      where: {
        entityKind: { in: ["OFFER", "NEED"] },
        entityId: { in: [offer.id, need.id] },
      },
    });
    await db.organization.delete({ where: { id: organization.id } });
    await db.category.delete({ where: { id: category.id } });
  });
});
