import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "@/server/api/root";
import type { Context } from "@/server/api/trpc";
import { getPrisma } from "@/server/db/client";

const db = getPrisma();
let userId: string;

function callerFor(currentSessionId: string) {
  const context: Context = {
    db,
    session: {
      session: { id: currentSessionId, activeOrganizationId: null },
      user: {
        id: userId,
        email: `sessions-${userId}@test.local`,
        name: "Sessões de teste",
        emailVerified: true,
        locale: "pt",
      },
    } as unknown as Context["session"],
    headers: new Headers(),
    locale: "pt",
    activeOrganizationId: null,
    membership: null,
  };

  return appRouter.createCaller(context);
}

beforeAll(async () => {
  userId = randomUUID();

  await db.user.create({
    data: {
      id: userId,
      name: "Sessões de teste",
      email: `sessions-${userId}@test.local`,
    },
  });
});

afterAll(async () => {
  await db.session.deleteMany({ where: { userId } });
  await db.user.deleteMany({ where: { id: userId } });
});

describe("limpeza de sessões", () => {
  it("remove expiradas e duplicadas, mantendo a atual e uma por dispositivo", async () => {
    const now = Date.now();
    const future = new Date(now + 7 * 24 * 60 * 60 * 1000);
    const past = new Date(now - 60 * 60 * 1000);
    const currentId = randomUUID();
    const duplicateId = randomUUID();
    const headlessLatestId = randomUUID();
    const headlessOldId = randomUUID();
    const expiredId = randomUUID();
    const otherDeviceId = randomUUID();

    const sessions = [
      {
        id: currentId,
        userAgent: "Mozilla/5.0 Firefox/161.0",
        ipAddress: "127.0.0.1",
        createdAt: new Date(now - 1000),
        expiresAt: future,
      },
      {
        id: duplicateId,
        userAgent: "Mozilla/5.0 Firefox/161.0",
        ipAddress: "127.0.0.1",
        createdAt: new Date(now - 2000),
        expiresAt: future,
      },
      {
        id: headlessLatestId,
        userAgent: "HeadlessChrome/156.0",
        ipAddress: "0000:0000:0000:0000:0000:0000:0000:0000",
        createdAt: new Date(now - 3000),
        expiresAt: future,
      },
      {
        id: headlessOldId,
        userAgent: "HeadlessChrome/156.0",
        ipAddress: "0000:0000:0000:0000:0000:0000:0000:0000",
        createdAt: new Date(now - 4000),
        expiresAt: future,
      },
      {
        id: expiredId,
        userAgent: "Mozilla/5.0 Firefox/159.0",
        ipAddress: "127.0.0.1",
        createdAt: new Date(now - 5000),
        expiresAt: past,
      },
      {
        id: otherDeviceId,
        userAgent: "Mozilla/5.0 Safari/605.1",
        ipAddress: "10.0.0.1",
        createdAt: new Date(now - 6000),
        expiresAt: future,
      },
    ];

    for (const session of sessions) {
      await db.session.create({
        data: {
          ...session,
          token: randomUUID(),
          userId,
        },
      });
    }

    const result = await callerFor(currentId).me.pruneSessions();

    expect(result.removed).toBe(3);

    const remaining = await db.session.findMany({
      where: { userId },
      select: { id: true },
    });

    expect(remaining.map((session) => session.id).sort()).toEqual(
      [currentId, headlessLatestId, otherDeviceId].sort(),
    );
  });
});
