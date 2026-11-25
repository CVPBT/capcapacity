import { type APIRequestContext, expect, test } from "@playwright/test";

type CategoryResponse = Array<{
  result: {
    data: {
      json: Array<{ id: string; slug: string }>;
    };
  };
}>;

async function createPublishedListing(
  request: APIRequestContext,
  origin: string,
  options: {
    suffix: string;
    title: string;
    status: "ACTIVE" | "DRAFT";
  },
) {
  const email = `e2e-discovery-${options.status.toLowerCase()}-${options.suffix}@example.com`;

  const signUp = await request.post(`${origin}/api/auth/sign-up/email`, {
    headers: { Origin: origin },
    data: {
      name: "E2E Discovery",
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
        name: `E2E Discovery ${options.suffix}`,
        slug: `e2e-discovery-${options.suffix}`,
      },
    },
  );
  if (!organization.ok()) {
    console.error(
      "organization/create failed",
      organization.status(),
      await organization.text(),
    );
  }
  expect(organization.ok()).toBeTruthy();
  const organizationPayload = (await organization.json()) as { id: string };

  const setActive = await request.post(
    `${origin}/api/auth/organization/set-active`,
    {
      headers: { Origin: origin },
      data: { organizationId: organizationPayload.id },
    },
  );
  expect(setActive.ok()).toBeTruthy();

  const categoriesResponse = await request.get(
    `${origin}/api/trpc/category.list?batch=1&input=%7B%220%22%3A%7B%22json%22%3Anull%7D%7D`,
  );
  const categories = (await categoriesResponse.json()) as CategoryResponse;
  const cnc = categories[0]?.result.data.json.find(
    (category) => category.slug === "producao-cnc",
  );
  expect(cnc).toBeDefined();

  const createOffer = await request.post(
    `${origin}/api/trpc/offer.create?batch=1`,
    {
      headers: { Origin: origin },
      data: {
        "0": {
          json: {
            categoryId: cnc?.id,
            title: options.title,
            description: "Descrição de teste da descoberta pública.",
            attributes: {
              productionType: "CNC",
              materials: ["steel"],
              monthlyCapacity: 12000,
            },
            status: options.status,
          },
        },
      },
    },
  );
  expect(createOffer.ok()).toBeTruthy();

  const payload = (await createOffer.json()) as Array<{
    result?: { data?: { json?: { id?: string } } };
  }>;

  return { id: payload[0]?.result?.data?.json?.id };
}

test("um visitante vê o mercado e o detalhe sem sessão", async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";
  const suffix = String(Date.now());
  const title = `Oferta pública E2E ${suffix}`;
  const publisher = await browser.newContext();

  try {
    await createPublishedListing(publisher.request, origin, {
      suffix,
      title,
      status: "ACTIVE",
    });

    // Contexto novo = sem cookie de sessão.
    const visitor = await browser.newContext();
    const page = await visitor.newPage();

    await page.goto("/pt/market?tab=offers");
    await expect(
      page.getByRole("heading", { name: "Mercado de capacidade" }),
    ).toBeVisible();
    await expect(
      page.locator("header").getByRole("link", { name: "Entrar", exact: true }),
    ).toBeVisible();

    const listingLink = page.getByRole("link", { name: title, exact: true });
    await expect(listingLink).toBeVisible();
    await listingLink.click();

    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Entrar para ver o contacto" }),
    ).toBeVisible();

    await visitor.close();
  } finally {
    await publisher.close();
  }
});

test("o CTA de contacto leva o visitante ao sign-in", async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";
  const suffix = String(Date.now());
  const title = `Oferta contacto E2E ${suffix}`;
  const publisher = await browser.newContext();

  try {
    const listing = await createPublishedListing(publisher.request, origin, {
      suffix,
      title,
      status: "ACTIVE",
    });

    const visitor = await browser.newContext();
    const page = await visitor.newPage();

    await page.goto(`/pt/offers/${listing.id}`);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page
      .getByRole("link", { name: "Entrar para ver o contacto" })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/pt/sign-in\\?next=%2Foffers%2F${listing.id}$`),
    );

    await visitor.close();
  } finally {
    await publisher.close();
  }
});

test("uma oferta DRAFT não aparece na pesquisa pública", async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";
  const suffix = String(Date.now());
  const nonce = `rascunho${suffix}`;
  const title = `Oferta ${nonce}`;
  const publisher = await browser.newContext();

  try {
    await createPublishedListing(publisher.request, origin, {
      suffix,
      title,
      status: "DRAFT",
    });

    const visitor = await browser.newContext();
    const page = await visitor.newPage();

    await page.goto(`/pt/market?tab=offers&q=${encodeURIComponent(nonce)}`);
    await expect(page.getByText("Sem resultados para mostrar")).toBeVisible();
    await expect(
      page.getByRole("link", { name: title, exact: true }),
    ).toHaveCount(0);

    await visitor.close();
  } finally {
    await publisher.close();
  }
});
