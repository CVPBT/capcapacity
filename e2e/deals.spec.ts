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
  const email = `${name.toLowerCase().replace(/\s+/g, "-")}-${suffix}@example.com`;
  const signUp = await request.post(`${origin}/api/auth/sign-up/email`, {
    headers: { Origin: origin },
    data: {
      name,
      email,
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

  const contract = await mutate(request, origin, "contract.accept", {});
  expect(contract.error).toBeUndefined();

  return { email };
}

test("o destinatário analisa a proposta na correspondência antes de aceitar", async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3000";
  const suffix = String(Date.now());
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();

  try {
    const sender = await signUpAndCreateOrganization(
      contextA.request,
      origin,
      "E2E Deals Remetente",
      suffix,
    );
    await signUpAndCreateOrganization(
      contextB.request,
      origin,
      "E2E Deals Recetora",
      suffix,
    );

    const senderContact = `remetente-${suffix}@example.com`;
    const profile = await mutate(
      contextA.request,
      origin,
      "organization.updateProfile",
      {
        metadata: {
          contactName: "Contacto Remetente",
          contactEmail: senderContact,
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

    const offerResult = await mutate(contextB.request, origin, "offer.create", {
      categoryId: cnc?.id,
      title: "Oferta E2E para analisar",
      attributes,
      status: "ACTIVE",
    });
    const offer = offerResult.result?.data?.json as { id: string };
    expect(offer.id).toBeTruthy();

    const needResult = await mutate(contextA.request, origin, "need.create", {
      categoryId: cnc?.id,
      title: "Necessidade E2E do remetente",
      attributes,
      status: "ACTIVE",
    });
    const need = needResult.result?.data?.json as { id: string };
    expect(need.id).toBeTruthy();

    const request = await mutate(contextA.request, origin, "intro.request", {
      offerId: offer.id,
      message: "Temos capacidade para este volume.",
      acknowledgeTerms: true,
    });
    expect(request.error).toBeUndefined();

    const page = await contextB.newPage();
    await page.goto(`${origin}/pt/company/deals`, {
      waitUntil: "networkidle",
    });

    await expect(page.getByRole("heading", { name: "Negócios" })).toBeVisible();
    await expect(page.getByText("Pedido", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Ver correspondência", exact: true }),
    ).toBeVisible();

    // A identidade e o contacto do requerente continuam ocultos na inbox.
    await expect(page.getByText(sender.email)).toHaveCount(0);
    await expect(page.getByText(senderContact)).toHaveCount(0);
    await expect(
      page.getByText("Temos capacidade para este volume."),
    ).toHaveCount(0);

    await page
      .getByRole("link", { name: "Ver correspondência", exact: true })
      .click();
    await page.waitForURL(/\/pt\/matches\//);

    // O ecrã de matching mostra a listagem do requerente e os fatores do par.
    await expect(
      page.getByRole("heading", { name: "Necessidade E2E do remetente" }),
    ).toBeVisible();
    await expect(page.getByText("Contacto Remetente")).toHaveCount(0);
    await expect(page.getByText(senderContact)).toHaveCount(0);
  } finally {
    await contextA.close();
    await contextB.close();
  }
});
