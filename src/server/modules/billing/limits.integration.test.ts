import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/server/db/client";
import { createOffer } from "@/server/modules/offers/service";

const db = getPrisma();
const createdOrganizationIds: string[] = [];
let categoryId: string;

async function createOrganization(name: string) {
  const id = randomUUID();

  await db.organization.create({
    data: {
      id,
      name,
      slug: `test-${randomUUID()}`,
    },
  });

  createdOrganizationIds.push(id);
  return id;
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

describe("limites do plano gratuito", () => {
  it("bloqueia a quarta oferta e liberta quota ao arquivar", async () => {
    const org = await createOrganization("Empresa Limites");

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
