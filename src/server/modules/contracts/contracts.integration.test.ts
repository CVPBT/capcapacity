import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "@/server/api/root";
import { contractRouter } from "@/server/api/routers/contract";
import type { Context } from "@/server/api/trpc";
import { getPrisma } from "@/server/db/client";
import {
  acceptContract,
  CURRENT_TERMS_VERSION,
  getActiveContract,
  hasActiveContract,
  requireActiveContract,
} from "@/server/modules/contracts/service";

const db = getPrisma();
const organizationIds: string[] = [];
const userIds: string[] = [];
let categoryId: string;

type Caller = ReturnType<typeof appRouter.createCaller>;

type TestOrganization = {
  id: string;
  userId: string;
  role: string;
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

function callerFor(organization: TestOrganization): Caller {
  return appRouter.createCaller(
    buildContext({
      organizationId: organization.id,
      role: organization.role,
      userId: organization.userId,
      email: `user-${organization.id}@test.local`,
    }),
  );
}

async function createOrganization(
  label: string,
  role = "owner",
): Promise<TestOrganization> {
  const id = randomUUID();
  const userId = randomUUID();
  const contact = {
    name: `Contacto ${label}`,
    email: `contacto-${label.toLowerCase()}-${id.slice(0, 8)}@example.com`,
    phone: `91000${id.slice(0, 4)}`,
  };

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
      name: `Empresa ${label}`,
      slug: `empresa-${label.toLowerCase()}-${randomUUID()}`,
      metadata: JSON.stringify({
        contactName: contact.name,
        contactEmail: contact.email,
        contactPhone: contact.phone,
      }),
    },
  });
  await db.member.create({
    data: {
      id: randomUUID(),
      organizationId: id,
      userId,
      role,
    },
  });

  organizationIds.push(id);
  userIds.push(userId);

  return { id, userId, role, contact };
}

beforeAll(async () => {
  const category = await db.category.create({
    data: {
      name: "Categoria de teste dos contratos",
      slug: `contracts-test-${randomUUID()}`,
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
  await db.organizationContract.deleteMany({
    where: { organizationId: { in: organizationIds } },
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
  await db.member.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.organization.deleteMany({
    where: { id: { in: organizationIds } },
  });
  await db.user.deleteMany({ where: { id: { in: userIds } } });
  await db.category.deleteMany({ where: { id: categoryId } });
});

describe("contrato da organização", () => {
  it("aceita uma vez por owner/admin, é idempotente e rejeita membros", async () => {
    const owner = await createOrganization("Owner", "owner");
    const admin = await createOrganization("Admin", "admin");
    const member = await createOrganization("Member", "member");

    const ownerContract = await acceptContract({
      db,
      organizationId: owner.id,
      userId: owner.userId,
      role: "owner",
      termsVersion: CURRENT_TERMS_VERSION,
    });

    expect(ownerContract.termsVersion).toBe(CURRENT_TERMS_VERSION);
    expect(ownerContract.acceptedAt).toBeInstanceOf(Date);
    expect(ownerContract.acceptedByUserId).toBe(owner.userId);
    expect(ownerContract.acceptedBy.name).toBe("Utilizador Owner");
    expect(await hasActiveContract(db, owner.id)).toBe(true);

    // Repetir devolve o registo original, sem trocar autor/data.
    const repeated = await acceptContract({
      db,
      organizationId: owner.id,
      userId: owner.userId,
      role: "owner",
    });

    expect(repeated.id).toBe(ownerContract.id);
    expect(repeated.acceptedAt.getTime()).toBe(
      ownerContract.acceptedAt.getTime(),
    );
    expect(repeated.acceptedByUserId).toBe(owner.userId);

    const adminContract = await acceptContract({
      db,
      organizationId: admin.id,
      userId: admin.userId,
      role: "admin",
    });

    expect(adminContract.acceptedByUserId).toBe(admin.userId);

    await expect(
      acceptContract({
        db,
        organizationId: member.id,
        userId: member.userId,
        role: "member",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      acceptContract({
        db,
        organizationId: owner.id,
        userId: owner.userId,
        role: "owner",
        termsVersion: "versao-antiga",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const active = await getActiveContract(db, owner.id);
    expect(active?.id).toBe(ownerContract.id);

    await expect(requireActiveContract(db, member.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });
  });

  it("bloqueia matches e criação de publicações sem contrato", async () => {
    const organization = await createOrganization("Sem contrato");
    const caller = callerFor(organization);

    await expect(caller.match.filters()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });
    await expect(caller.match.list({ scope: "all" })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });
    await expect(
      caller.offer.create({
        categoryId,
        title: "Oferta bloqueada",
        status: "ACTIVE",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });
    await expect(
      caller.need.create({
        categoryId,
        title: "Necessidade bloqueada",
        status: "ACTIVE",
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });

    await acceptContract({
      db,
      organizationId: organization.id,
      userId: organization.userId,
      role: organization.role,
    });

    expect(await caller.match.filters()).toEqual({ offers: [], needs: [] });
    expect(await caller.match.list({ scope: "all" })).toEqual([]);

    const offer = await caller.offer.create({
      categoryId,
      title: "Oferta desbloqueada",
      attributes: { capacity: 100 },
      status: "ACTIVE",
    });
    const need = await caller.need.create({
      categoryId,
      title: "Necessidade desbloqueada",
      attributes: { capacity: 100 },
      status: "ACTIVE",
    });

    expect(offer.status).toBe("ACTIVE");
    expect(need.status).toBe("ACTIVE");
  });

  it("bloqueia o detalhe completo e o match por par sem contrato", async () => {
    const organization = await createOrganization("Detalhe bloqueado");
    const other = await createOrganization("Contraparte bloqueada");
    const caller = callerFor(organization);
    const offer = await db.offer.create({
      data: {
        organizationId: organization.id,
        categoryId,
        title: "Oferta sem contrato",
        attributes: { capacity: 100 },
        status: "ACTIVE",
      },
      select: { id: true },
    });
    const need = await db.need.create({
      data: {
        organizationId: other.id,
        categoryId,
        title: "Necessidade sem contrato",
        attributes: { capacity: 100 },
        status: "ACTIVE",
      },
      select: { id: true },
    });

    await expect(caller.offer.byId({ id: offer.id })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });
    await expect(caller.need.byId({ id: need.id })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });
    await expect(
      caller.match.byPair({
        offerId: offer.id,
        needId: need.id,
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });
  });

  it("exige confirmação no pedido e só revela contactos com os dois contratos", async () => {
    const buyer = await createOrganization("Comprador");
    const supplier = await createOrganization("Fornecedor");
    const outsider = await createOrganization("Sem contrato");

    await acceptContract({
      db,
      organizationId: buyer.id,
      userId: buyer.userId,
      role: "owner",
    });

    const buyerCaller = callerFor(buyer);
    const supplierCaller = callerFor(supplier);
    const outsiderCaller = callerFor(outsider);

    const need = await buyerCaller.need.create({
      categoryId,
      title: "Necessidade do comprador",
      attributes: { capacity: 100 },
      status: "ACTIVE",
    });
    const offer = await db.offer.create({
      data: {
        organizationId: supplier.id,
        categoryId,
        title: "Oferta do fornecedor",
        attributes: { capacity: 100 },
        status: "ACTIVE",
      },
    });

    await expect(
      outsiderCaller.intro.request({
        offerId: offer.id,
        acknowledgeTerms: true,
      }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });

    await expect(
      buyerCaller.intro.request({ offerId: offer.id }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "TERMS_ACKNOWLEDGEMENT_REQUIRED",
    });
    await expect(
      buyerCaller.intro.request({
        offerId: offer.id,
        acceptTerms: true,
        termsVersion: CURRENT_TERMS_VERSION,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "TERMS_ACKNOWLEDGEMENT_REQUIRED",
    });

    const introduction = await buyerCaller.intro.request({
      offerId: offer.id,
      message: "Temos interesse na capacidade.",
      acknowledgeTerms: true,
    });

    expect(introduction.status).toBe("REQUESTED");
    expect(introduction.termsAcknowledgedAt).toBeInstanceOf(Date);
    expect(introduction.termsAcknowledgedByUserId).toBe(buyer.userId);
    expect(introduction.fromOrganizationContract?.acceptedAt).toBeInstanceOf(
      Date,
    );
    expect(introduction.toOrganizationContract).toBeNull();
    expect(introduction.contactRevealedAt).toBeNull();
    expect(introduction).not.toHaveProperty("contact");
    expect(need.id).toBeTruthy();

    const beforeBuyer = await buyerCaller.intro.get({ id: introduction.id });

    expect(beforeBuyer.contact).toBeNull();
    expect(JSON.stringify(beforeBuyer)).not.toContain(supplier.contact.email);

    // O fornecedor ainda não assinou o contrato: não pode ver nem aceitar o
    // pedido. A introdução fica pendente até a empresa assinar.
    await expect(
      supplierCaller.intro.get({ id: introduction.id }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });
    await expect(
      supplierCaller.intro.accept({ id: introduction.id }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });

    await acceptContract({
      db,
      organizationId: supplier.id,
      userId: supplier.userId,
      role: "owner",
    });

    const accepted = await supplierCaller.intro.accept({
      id: introduction.id,
    });

    expect(accepted.status).toBe("ACCEPTED");
    expect(accepted.contactRevealedAt).toBeInstanceOf(Date);
    expect(accepted).not.toHaveProperty("contact");

    const buyerView = await buyerCaller.intro.get({ id: introduction.id });
    const supplierView = await supplierCaller.intro.get({
      id: introduction.id,
    });

    expect(buyerView.contactRevealedAt).toBeInstanceOf(Date);
    expect(buyerView.contact).toEqual(supplier.contact);
    expect(supplierView.contact).toEqual(buyer.contact);
  });

  it("revela o contacto na aceitação quando ambos os contratos já existem", async () => {
    const buyer = await createOrganization("Comprador com contrato");
    const supplier = await createOrganization("Fornecedor com contrato");

    await Promise.all([
      acceptContract({
        db,
        organizationId: buyer.id,
        userId: buyer.userId,
        role: "owner",
      }),
      acceptContract({
        db,
        organizationId: supplier.id,
        userId: supplier.userId,
        role: "owner",
      }),
    ]);

    const buyerCaller = callerFor(buyer);
    const supplierCaller = callerFor(supplier);

    await buyerCaller.need.create({
      categoryId,
      title: "Necessidade com contrato",
      attributes: { capacity: 100 },
      status: "ACTIVE",
    });
    const offer = await supplierCaller.offer.create({
      categoryId,
      title: "Oferta com contrato",
      attributes: { capacity: 100 },
      status: "ACTIVE",
    });

    const introduction = await buyerCaller.intro.request({
      offerId: offer.id,
      acknowledgeTerms: true,
    });
    const accepted = await supplierCaller.intro.accept({
      id: introduction.id,
    });

    expect(accepted.status).toBe("ACCEPTED");
    expect(accepted.contactRevealedAt).toBeInstanceOf(Date);

    const buyerView = await buyerCaller.intro.get({ id: introduction.id });

    expect(buyerView.contact).toEqual(supplier.contact);
  });

  it("expõe o estado e a aceitação pelo router", async () => {
    const organization = await createOrganization("Router");
    const caller = contractRouter.createCaller(
      buildContext({
        organizationId: organization.id,
        role: organization.role,
        userId: organization.userId,
        email: `router-${organization.userId}@test.local`,
      }),
    );

    const before = await caller.status();

    expect(before).toMatchObject({
      active: false,
      termsVersion: CURRENT_TERMS_VERSION,
      canAccept: true,
      contract: null,
    });

    const accepted = await caller.accept({
      termsVersion: CURRENT_TERMS_VERSION,
    });

    expect(accepted.acceptedByUserId).toBe(organization.userId);

    const after = await caller.status();

    expect(after.active).toBe(true);
    expect(after.contract?.id).toBe(accepted.id);
  });
});
