import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/server/db/client";
import {
  getContactForPair,
  getContactQuota,
  unlockContact,
} from "@/server/modules/contacts/service";
import { createOffer } from "@/server/modules/offers/service";

const db = getPrisma();
const createdOrganizationIds: string[] = [];
let categoryId: string;

async function createOrganization(
  name: string,
  contact: { name: string; email: string; phone: string },
) {
  const id = randomUUID();

  await db.organization.create({
    data: {
      id,
      name,
      slug: `test-${randomUUID()}`,
      metadata: JSON.stringify({
        contactName: contact.name,
        contactEmail: contact.email,
        contactPhone: contact.phone,
      }),
    },
  });

  createdOrganizationIds.push(id);
  return id;
}

async function createPair(
  offerOrganizationId: string,
  needOrganizationId: string,
) {
  const suffix = randomUUID();

  const offer = await db.offer.create({
    data: {
      organizationId: offerOrganizationId,
      categoryId,
      title: `Oferta teste ${suffix}`,
      attributes: { capacity: 100 },
      status: "ACTIVE",
    },
  });

  const need = await db.need.create({
    data: {
      organizationId: needOrganizationId,
      categoryId,
      title: `Necessidade teste ${suffix}`,
      attributes: { capacity: 100 },
      status: "ACTIVE",
    },
  });

  return { offer, need };
}

beforeAll(async () => {
  const category = await db.category.create({
    data: {
      name: "Categoria de teste",
      slug: `test-${randomUUID()}`,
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
  await db.organization.deleteMany({
    where: { id: { in: createdOrganizationIds } },
  });
  await db.category.delete({ where: { id: categoryId } }).catch(() => {});
  await db.$disconnect();
});

describe("desbloqueio de contactos", () => {
  it("só devolve o contacto depois de desbloquear e é idempotente", async () => {
    const orgA = await createOrganization("Empresa A", {
      name: "Contacto A",
      email: "a@example.com",
      phone: "910000001",
    });
    const orgB = await createOrganization("Empresa B", {
      name: "Contacto B",
      email: "b@example.com",
      phone: "910000002",
    });
    const { offer, need } = await createPair(orgA, orgB);

    await expect(
      getContactForPair({
        db,
        organizationId: orgA,
        offerId: offer.id,
        needId: need.id,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const first = await unlockContact({
      db,
      organizationId: orgA,
      role: "owner",
      offerId: offer.id,
      needId: need.id,
    });

    expect(first.contact).toEqual({
      name: "Contacto B",
      email: "b@example.com",
      phone: "910000002",
    });
    expect(first.quota.used).toBe(1);

    const second = await unlockContact({
      db,
      organizationId: orgA,
      role: "owner",
      offerId: offer.id,
      needId: need.id,
    });

    expect(second.contact).toEqual(first.contact);
    expect(second.quota.used).toBe(1);
    expect(
      await db.matchAccess.count({
        where: { organizationId: orgA, accessType: "CONTACT" },
      }),
    ).toBe(1);

    const contact = await getContactForPair({
      db,
      organizationId: orgA,
      offerId: offer.id,
      needId: need.id,
    });

    expect(contact.contact.email).toBe("b@example.com");
  });

  it("não deixa desbloquear pares entre outras empresas", async () => {
    const orgA = await createOrganization("Empresa A2", {
      name: "A",
      email: "a2@example.com",
      phone: "910000003",
    });
    const orgB = await createOrganization("Empresa B2", {
      name: "B",
      email: "b2@example.com",
      phone: "910000004",
    });
    const orgC = await createOrganization("Empresa C2", {
      name: "C",
      email: "c2@example.com",
      phone: "910000005",
    });
    const { offer, need } = await createPair(orgB, orgC);

    await expect(
      unlockContact({
        db,
        organizationId: orgA,
        role: "owner",
        offerId: offer.id,
        needId: need.id,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("não deixa um viewer consumir quota", async () => {
    const orgA = await createOrganization("Empresa A3", {
      name: "A",
      email: "a3@example.com",
      phone: "910000006",
    });
    const orgB = await createOrganization("Empresa B3", {
      name: "B",
      email: "b3@example.com",
      phone: "910000007",
    });
    const { offer, need } = await createPair(orgA, orgB);

    await expect(
      unlockContact({
        db,
        organizationId: orgA,
        role: "viewer",
        offerId: offer.id,
        needId: need.id,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    expect(
      await db.matchAccess.count({
        where: { organizationId: orgA, accessType: "CONTACT" },
      }),
    ).toBe(0);
  });

  it("recusa um acesso expirado", async () => {
    const orgA = await createOrganization("Empresa A4", {
      name: "A",
      email: "a4@example.com",
      phone: "910000011",
    });
    const orgB = await createOrganization("Empresa B4", {
      name: "B",
      email: "b4@example.com",
      phone: "910000012",
    });
    const { offer, need } = await createPair(orgA, orgB);

    const match = await db.match.create({
      data: {
        offerId: offer.id,
        needId: need.id,
        compatibilityScore: 1,
        coverageScore: 1,
        confidenceScore: 1,
        explanation: {},
      },
    });

    await db.matchAccess.create({
      data: {
        matchId: match.id,
        organizationId: orgA,
        accessType: "CONTACT",
        expiresAt: new Date(Date.now() - 60_000),
      },
    });

    await expect(
      getContactForPair({
        db,
        organizationId: orgA,
        offerId: offer.id,
        needId: need.id,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("aplica o limite mensal de desbloqueios", async () => {
    const orgD = await createOrganization("Empresa D", {
      name: "D",
      email: "d@example.com",
      phone: "910000008",
    });
    const orgE = await createOrganization("Empresa E", {
      name: "E",
      email: "e@example.com",
      phone: "910000009",
    });

    for (let index = 0; index < 5; index += 1) {
      const { offer, need } = await createPair(orgD, orgE);
      const match = await db.match.create({
        data: {
          offerId: offer.id,
          needId: need.id,
          compatibilityScore: 1,
          coverageScore: 1,
          confidenceScore: 1,
          explanation: {},
        },
      });

      await db.matchAccess.create({
        data: {
          matchId: match.id,
          organizationId: orgD,
          accessType: "CONTACT",
        },
      });
    }

    const quota = await getContactQuota(db, orgD);
    expect(quota.used).toBe(5);
    expect(quota.remaining).toBe(0);

    const { offer, need } = await createPair(orgD, orgE);

    await expect(
      unlockContact({
        db,
        organizationId: orgD,
        role: "owner",
        offerId: offer.id,
        needId: need.id,
      }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });
});

describe("limites do plano gratuito", () => {
  it("bloqueia a quarta oferta e liberta quota ao arquivar", async () => {
    const org = await createOrganization("Empresa Limites", {
      name: "Limites",
      email: "limites@example.com",
      phone: "910000010",
    });

    const created = [];

    for (let index = 0; index < 3; index += 1) {
      created.push(
        await createOffer({
          db,
          organizationId: org,
          role: "owner",
          input: {
            categoryId,
            title: `Oferta limite ${index}`,
            attributes: { capacity: 100 },
            status: "ACTIVE",
          },
        }),
      );
    }

    await expect(
      createOffer({
        db,
        organizationId: org,
        role: "owner",
        input: {
          categoryId,
          title: "Oferta limite 4",
          attributes: { capacity: 100 },
          status: "ACTIVE",
        },
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await db.offer.update({
      where: { id: created[0].id },
      data: { status: "ARCHIVED" },
    });

    const fourth = await createOffer({
      db,
      organizationId: org,
      role: "owner",
      input: {
        categoryId,
        title: "Oferta limite 4",
        attributes: { capacity: 100 },
        status: "ACTIVE",
      },
    });

    expect(fourth.title).toBe("Oferta limite 4");
  });
});
