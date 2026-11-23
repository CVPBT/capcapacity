import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/server/db/client";
import { listMatches } from "@/server/modules/matching/service";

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

describe("contactos nas correspondências", () => {
  it("devolve o contacto da contraparte em cada lado do par", async () => {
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

    const matchesA = await listMatches({
      db,
      organizationId: orgA,
      scope: "all",
    });
    const pairA = matchesA.find(
      (match) => match.offerId === offer.id && match.needId === need.id,
    );

    expect(pairA).toBeDefined();
    expect(pairA?.contact).toEqual({
      name: "Contacto B",
      email: "b@example.com",
      phone: "910000002",
    });
    expect(pairA?.counterpart.organization).not.toHaveProperty("metadata");

    const matchesB = await listMatches({
      db,
      organizationId: orgB,
      scope: "all",
    });
    const pairB = matchesB.find(
      (match) => match.offerId === offer.id && match.needId === need.id,
    );

    expect(pairB).toBeDefined();
    expect(pairB?.contact).toEqual({
      name: "Contacto A",
      email: "a@example.com",
      phone: "910000001",
    });
  });

  it("não expõe contactos a empresas sem publicações no par", async () => {
    const orgA = await createOrganization("Empresa C", {
      name: "Contacto C",
      email: "c@example.com",
      phone: "910000003",
    });
    const orgB = await createOrganization("Empresa D", {
      name: "Contacto D",
      email: "d@example.com",
      phone: "910000004",
    });
    const orgE = await createOrganization("Empresa E", {
      name: "Contacto E",
      email: "e@example.com",
      phone: "910000005",
    });
    await createPair(orgA, orgB);

    const matches = await listMatches({
      db,
      organizationId: orgE,
      scope: "all",
    });

    expect(matches).toEqual([]);
  });

  it("devolve contact nulo quando a contraparte não publicou contactos", async () => {
    const orgA = await createOrganization("Empresa F", {
      name: "Contacto F",
      email: "f@example.com",
      phone: "910000006",
    });
    const orgB = await createOrganization("Empresa G", {
      name: "",
      email: "",
      phone: "",
    });
    const { offer, need } = await createPair(orgA, orgB);

    const matches = await listMatches({
      db,
      organizationId: orgA,
      scope: "all",
    });
    const pair = matches.find(
      (match) => match.offerId === offer.id && match.needId === need.id,
    );

    expect(pair).toBeDefined();
    expect(pair?.contact).toBeNull();
  });
});
