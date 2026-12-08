import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "@/server/api/root";
import type { Context } from "@/server/api/trpc";
import { getPrisma } from "@/server/db/client";

const db = getPrisma();
let organizationId: string;
let userId: string;

function callerForActiveOrganization() {
  const context: Context = {
    db,
    session: {
      session: {
        id: `session-${userId}`,
        activeOrganizationId: organizationId,
      },
      user: {
        id: userId,
        email: `profile-${userId}@test.local`,
        name: "Gestor de perfil",
        emailVerified: true,
        locale: "pt",
      },
    } as unknown as Context["session"],
    headers: new Headers(),
    locale: "pt",
    activeOrganizationId: organizationId,
    membership: {
      id: `member-${userId}`,
      role: "owner",
    },
  };

  return appRouter.createCaller(context);
}

beforeAll(async () => {
  organizationId = randomUUID();
  userId = randomUUID();

  await db.user.create({
    data: {
      id: userId,
      name: "Gestor de perfil",
      email: `profile-${userId}@test.local`,
    },
  });
  await db.organization.create({
    data: {
      id: organizationId,
      name: "Empresa com País",
      slug: `empresa-com-pais-${randomUUID()}`,
      metadata: JSON.stringify({ sector: "cnc" }),
    },
  });
  await db.member.create({
    data: {
      id: randomUUID(),
      organizationId,
      userId,
      role: "owner",
    },
  });
});

afterAll(async () => {
  await db.companyProfile.deleteMany({ where: { organizationId } });
  await db.member.deleteMany({ where: { organizationId } });
  await db.organization.deleteMany({ where: { id: organizationId } });
  await db.user.deleteMany({ where: { id: userId } });
});

describe("perfil da organização", () => {
  it("guarda o país ISO e devolve os metadados no perfil", async () => {
    const caller = callerForActiveOrganization();

    await caller.organization.updateProfile({
      location: "Rua do Porto 10",
      metadata: {
        sector: "cnc",
        companySize: "51-200",
        country: "PT",
        certifications: ["ISO 9001"],
      },
    });

    const profile = await caller.organization.profile();

    expect(profile.metadata).toMatchObject({
      sector: "cnc",
      companySize: "51-200",
      country: "PT",
      certifications: ["ISO 9001"],
    });
    expect(profile.profile?.location).toBe("Rua do Porto 10");

    const stored = await db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { metadata: true },
    });

    expect(JSON.parse(stored.metadata ?? "{}")).toMatchObject({
      country: "PT",
      sector: "cnc",
    });
  });

  it("rejeita um país que não seja um código ISO alpha-2", async () => {
    const caller = callerForActiveOrganization();

    await expect(
      caller.organization.updateProfile({
        metadata: { country: "Portugal" },
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller.organization.updateProfile({
        metadata: { country: "pt" },
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const profile = await caller.organization.profile();

    expect(profile.metadata.country).toBe("PT");
  });
});
