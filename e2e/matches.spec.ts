import { type APIRequestContext, expect, test } from "@playwright/test";

type CategoryResponse = Array<{
  result: {
    data: {
      json: Array<{ id: string; slug: string }>;
    };
  };
}>;

async function signUpAndCreateOrganization(
  request: APIRequestContext,
  origin: string,
  name: string,
  suffix: string,
) {
  const email = `e2e-matches-${suffix}@example.com`;
  const slug = `e2e-matches-${suffix}`;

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
      data: { name, slug },
    },
  );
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

  return { slug };
}

async function createOffer(
  request: APIRequestContext,
  origin: string,
  title: string,
) {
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
            title,
            description: "Descrição de teste do fluxo de correspondências.",
            attributes: {
              productionType: "CNC",
              materials: ["steel"],
              monthlyCapacity: 12000,
            },
            status: "ACTIVE",
          },
        },
      },
    },
  );
  expect(createOffer.ok()).toBeTruthy();

  const payload = (await createOffer.json()) as Array<{
    result?: { data?: { json?: { id?: string } } };
  }>;

  return payload[0]?.result?.data?.json?.id as string;
}

test("o detalhe de uma oferta encaminha o visitante para o sign-in", async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";
  const suffix = String(Date.now());
  const title = `Oferta matches E2E ${suffix}`;
  const publisher = await browser.newContext();

  try {
    await signUpAndCreateOrganization(
      publisher.request,
      origin,
      `E2E Matches Publisher ${suffix}`,
      `publisher-${suffix}`,
    );
    const offerId = await createOffer(publisher.request, origin, title);

    const visitor = await browser.newContext();
    const page = await visitor.newPage();

    await page.goto(`/pt/offers/${offerId}`);
    await expect(page).toHaveURL(
      new RegExp(`/pt/sign-in\\?next=%2Foffers%2F${offerId}$`),
    );
    await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();

    await visitor.close();
  } finally {
    await publisher.close();
  }
});

test("com sessão, o CTA do detalhe abre as correspondências filtradas", async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";
  const suffix = String(Date.now());
  const title = `Oferta matches autenticada ${suffix}`;
  const publisher = await browser.newContext();
  const member = await browser.newContext();

  try {
    await signUpAndCreateOrganization(
      publisher.request,
      origin,
      `E2E Matches Publisher ${suffix}`,
      `publisher-auth-${suffix}`,
    );
    const offerId = await createOffer(publisher.request, origin, title);

    await signUpAndCreateOrganization(
      member.request,
      origin,
      `E2E Matches Member ${suffix}`,
      `member-${suffix}`,
    );

    const page = await member.newPage();
    await page.goto(`/pt/offers/${offerId}`);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.getByRole("link", { name: "Ver correspondências" }).click();

    await expect(page).toHaveURL(
      new RegExp(`/pt/matches\\?listing=offer:${offerId}$`),
    );
    await expect(
      page.getByRole("heading", { level: 1, name: "Correspondências" }),
    ).toBeVisible();
    await expect(page.getByText("Filtro ativo")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Limpar filtro" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Limpar filtro" }).click();
    await expect(page).toHaveURL(/\/pt\/matches$/);
    await expect(page.getByText("Filtro ativo")).toHaveCount(0);

    await member.close();
  } finally {
    await publisher.close();
  }
});

test("sem sessão, /matches redireciona para o sign-in", async ({
  page,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";

  await page.goto(`${origin}/pt/matches`);

  await expect(page).toHaveURL(/\/pt\/sign-in\?next=%2Fmatches$/);
  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
});

test("o mercado tem dois tabs, histórico e teclado", async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";
  const member = await browser.newContext();

  try {
    await signUpAndCreateOrganization(
      member.request,
      origin,
      "E2E Market Member",
      `market-${Date.now()}`,
    );
    const page = await member.newPage();

    await page.goto(`${origin}/pt/market`);
    await expect(
      page.getByRole("heading", { name: "Mercado de capacidade" }),
    ).toBeVisible();

    const header = page.locator("header");
    await expect(
      header.getByRole("link", { name: "Mercado", exact: true }),
    ).toBeVisible();
    await expect(
      header.getByRole("link", { name: "Como funciona", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole("tab", { name: "Para ti" })).toHaveCount(0);

    const offers = page.getByRole("tab", { name: "Ofertas" });
    const needs = page.getByRole("tab", { name: "Necessidades" });

    await expect(offers).toHaveAttribute("aria-selected", "true");

    await needs.click();
    await expect(page).toHaveURL(/\/pt\/market\?tab=needs$/);
    await expect(needs).toHaveAttribute("aria-selected", "true");

    await offers.click();
    await expect(page).toHaveURL(/\/pt\/market\?tab=offers$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/pt\/market\?tab=needs$/);
    await expect(needs).toHaveAttribute("aria-selected", "true");

    await page.goBack();
    await expect(page).toHaveURL(/\/pt\/market$/);
    await expect(offers).toHaveAttribute("aria-selected", "true");

    await offers.focus();
    await page.keyboard.press("ArrowRight");
    await expect(needs).toBeFocused();
    await expect(needs).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/\/pt\/market\?tab=needs$/);

    await page.keyboard.press("Home");
    await expect(offers).toBeFocused();
    await expect(offers).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/\/pt\/market\?tab=offers$/);
  } finally {
    await member.close();
  }
});

test("?tab=forYou legado encaminha para as correspondências", async ({
  page,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";

  await page.goto(`${origin}/pt/market?tab=forYou`);

  await expect(page).toHaveURL(/\/pt\/sign-in\?next=%2Fmatches$/);
  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
});

test("os perfis de empresa exigem sessão e encaminham para matches", async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";
  const suffix = String(Date.now());
  const publisher = await browser.newContext();
  const visitor = await browser.newContext();

  try {
    const { slug } = await signUpAndCreateOrganization(
      publisher.request,
      origin,
      `E2E Matches Company ${suffix}`,
      `company-${suffix}`,
    );

    const visitorPage = await visitor.newPage();
    await visitorPage.goto(`/pt/companies/${slug}`);
    await expect(visitorPage).toHaveURL(
      new RegExp(`/pt/sign-in\\?next=%2Fcompanies%2F${slug}$`),
    );
    await expect(
      visitorPage.getByRole("heading", { name: "Entrar" }),
    ).toBeVisible();

    const memberPage = await publisher.newPage();
    await memberPage.goto(`/pt/companies/${slug}`);
    await memberPage
      .getByRole("link", { name: "Ver correspondências" })
      .click();
    await expect(memberPage).toHaveURL(
      new RegExp(`/pt/matches\\?company=${slug}$`),
    );
    await expect(
      memberPage.getByRole("heading", { level: 1, name: "Correspondências" }),
    ).toBeVisible();

    await visitor.close();
  } finally {
    await publisher.close();
  }
});
