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

type MatchPayload = {
  offerId: string;
  needId: string;
  contact: {
    name: string | null;
    email: string | null;
    phone: string | null;
  } | null;
};

test("os contactos das correspondências são partilhados diretamente", async ({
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

    const profileA = await mutate(
      contextA.request,
      origin,
      "organization.updateProfile",
      {
        metadata: {
          contactName: "Bruno Oferta",
          contactEmail: "bruno-oferta@example.com",
          contactPhone: "912345670",
        },
      },
    );
    expect(profileA.error).toBeUndefined();

    const profileB = await mutate(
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
    expect(profileB.error).toBeUndefined();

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

    // A publicação exposta não pode trazer contactos nem metadata.
    const offerDetail = await query(contextA.request, origin, "offer.byId", {
      id: offer.id,
    });
    const offerPayload = JSON.stringify(offerDetail.result?.data?.json ?? {});
    expect(offerPayload).not.toContain("ana-contacto@example.com");
    expect(offerPayload).not.toContain("metadata");

    const matchA = await query(contextA.request, origin, "match.list", {
      scope: "all",
    });
    const matchesA = matchA.result?.data?.json as MatchPayload[];
    const pairA = matchesA.find(
      (item) => item.offerId === offer.id && item.needId === need.id,
    );
    expect(pairA).toBeDefined();
    expect(pairA?.contact).toEqual({
      name: "Ana Contacto",
      email: "ana-contacto@example.com",
      phone: "912345678",
    });

    // O contacto é partilhado nos dois sentidos do par.
    const matchB = await query(contextB.request, origin, "match.list", {
      scope: "all",
    });
    const matchesB = matchB.result?.data?.json as MatchPayload[];
    const pairB = matchesB.find(
      (item) => item.offerId === offer.id && item.needId === need.id,
    );
    expect(pairB?.contact).toEqual({
      name: "Bruno Oferta",
      email: "bruno-oferta@example.com",
      phone: "912345670",
    });

    // Uma empresa sem publicações no par não recebe os contactos.
    const matchC = await query(contextC.request, origin, "match.list", {
      scope: "all",
    });
    const payloadC = JSON.stringify(matchC.result?.data?.json ?? {});
    expect(payloadC).not.toContain("ana-contacto@example.com");
    expect(payloadC).not.toContain("bruno-oferta@example.com");
  } finally {
    await contextA.close();
    await contextB.close();
    await contextC.close();
  }
});
