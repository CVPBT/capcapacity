import { type APIRequestContext, expect, test } from "@playwright/test";

type TrpcEnvelope = Array<{
  result?: { data?: { json?: unknown } };
  error?: { json?: { data?: { code?: string } } };
}>;

async function query(
  request: APIRequestContext,
  origin: string,
  procedure: string,
  input: unknown,
) {
  const response = await request.get(
    `${origin}/api/trpc/${procedure}?batch=1&input=${encodeURIComponent(
      JSON.stringify({ "0": { json: input } }),
    )}`,
  );
  const payload = (await response.json()) as TrpcEnvelope;
  return payload[0];
}

async function mutate(
  request: APIRequestContext,
  origin: string,
  procedure: string,
  input: unknown,
) {
  const response = await request.post(
    `${origin}/api/trpc/${procedure}?batch=1`,
    {
      headers: { Origin: origin },
      data: { "0": { json: input } },
    },
  );
  const payload = (await response.json()) as TrpcEnvelope;
  return payload[0];
}

async function signUpAndCreateOrganization(
  request: APIRequestContext,
  origin: string,
  name: string,
  suffix: string,
) {
  const signUp = await request.post(`${origin}/api/auth/sign-up/email`, {
    headers: { Origin: origin },
    data: {
      name,
      email: `${name.toLowerCase().replace(/\s+/g, "-")}-${suffix}@example.com`,
      password: "password123",
      locale: "pt",
    },
  });
  expect(signUp.ok()).toBeTruthy();

  const organization = await request.post(
    `${origin}/api/auth/organization/create`,
    {
      headers: { Origin: origin },
      data: {
        name,
        slug: `${name.toLowerCase().replace(/\s+/g, "-")}-${suffix}`,
      },
    },
  );
  expect(organization.ok()).toBeTruthy();
}

test("os contactos só saem do servidor depois do desbloqueio", async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";
  const suffix = String(Date.now());
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const contextC = await browser.newContext();

  try {
    await signUpAndCreateOrganization(
      contextA.request,
      origin,
      "E2E Contactos A",
      suffix,
    );
    await signUpAndCreateOrganization(
      contextB.request,
      origin,
      "E2E Contactos B",
      suffix,
    );
    await signUpAndCreateOrganization(
      contextC.request,
      origin,
      "E2E Contactos C",
      suffix,
    );

    // A empresa B define os contactos protegidos.
    const profile = await mutate(
      contextB.request,
      origin,
      "organization.updateProfile",
      {
        metadata: {
          contactName: "Ana Contacto",
          contactEmail: "ana-contacto@example.com",
          contactPhone: "912345678",
        },
      },
    );
    expect(profile.error).toBeUndefined();

    const categories = await query(
      contextA.request,
      origin,
      "category.list",
      null,
    );
    const categoryList = categories.result?.data?.json as Array<{
      id: string;
      slug: string;
    }>;
    const cnc = categoryList.find(
      (category) => category.slug === "producao-cnc",
    );
    expect(cnc).toBeDefined();

    const attributes = {
      productionType: "CNC",
      materials: ["steel"],
      monthlyCapacity: 12000,
    };

    const offerResult = await mutate(contextA.request, origin, "offer.create", {
      categoryId: cnc?.id,
      title: "Oferta E2E contactos",
      attributes,
      status: "ACTIVE",
    });
    expect(
      offerResult.result?.data,
      JSON.stringify(offerResult.result),
    ).toBeDefined();
    const offer = offerResult.result?.data?.json as { id: string };
    expect(offer.id).toBeTruthy();

    const needResult = await mutate(contextB.request, origin, "need.create", {
      categoryId: cnc?.id,
      title: "Necessidade E2E contactos",
      attributes,
      status: "ACTIVE",
    });
    const need = needResult.result?.data?.json as { id: string };
    expect(need.id).toBeTruthy();

    // A oferta exposta não pode trazer contactos nem metadata.
    const offerDetail = await query(contextA.request, origin, "offer.byId", {
      id: offer.id,
    });
    const offerPayload = JSON.stringify(offerDetail.result?.data?.json ?? {});
    expect(offerPayload).not.toContain("ana-contacto@example.com");
    expect(offerPayload).not.toContain("metadata");

    const match = await query(contextA.request, origin, "match.list", {
      scope: "all",
    });
    const matches = match.result?.data?.json as Array<{
      offerId: string;
      needId: string;
      contactUnlocked: boolean;
    }>;
    const pair = matches.find(
      (item) => item.offerId === offer.id && item.needId === need.id,
    );
    expect(pair).toBeDefined();
    expect(pair?.contactUnlocked).toBe(false);

    // Sem acesso, a consulta é recusada pelo servidor.
    const beforeUnlock = await query(
      contextA.request,
      origin,
      "match.contact",
      { offerId: offer.id, needId: need.id },
    );
    expect(
      beforeUnlock.error?.json?.data?.code,
      JSON.stringify(beforeUnlock),
    ).toBe("FORBIDDEN");

    // Uma empresa sem relação com o par também não consegue desbloquear.
    const outsider = await mutate(
      contextC.request,
      origin,
      "match.unlockContact",
      { offerId: offer.id, needId: need.id },
    );
    expect(outsider.error?.json?.data?.code).toBe("FORBIDDEN");

    const unlock = await mutate(
      contextA.request,
      origin,
      "match.unlockContact",
      { offerId: offer.id, needId: need.id },
    );
    const unlocked = unlock.result?.data?.json as {
      contact: {
        name: string | null;
        email: string | null;
        phone: string | null;
      };
      quota: { used: number; limit: number; remaining: number };
    };

    expect(unlocked.contact).toEqual({
      name: "Ana Contacto",
      email: "ana-contacto@example.com",
      phone: "912345678",
    });
    expect(unlocked.quota.used).toBe(1);
    expect(unlocked.quota.remaining).toBe(4);

    const unlockedAgain = await mutate(
      contextA.request,
      origin,
      "match.unlockContact",
      { offerId: offer.id, needId: need.id },
    );
    const repeated = unlockedAgain.result?.data?.json as {
      quota: { used: number };
    };
    expect(repeated.quota.used).toBe(1);

    const afterUnlock = await query(contextA.request, origin, "match.contact", {
      offerId: offer.id,
      needId: need.id,
    });
    const contact = afterUnlock.result?.data?.json as {
      contact: { email: string | null };
    };
    expect(contact.contact.email).toBe("ana-contacto@example.com");
  } finally {
    await contextA.close();
    await contextB.close();
    await contextC.close();
  }
});
