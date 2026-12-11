import { type APIRequestContext, expect, test } from "@playwright/test";
import { acceptContract } from "./helpers";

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
  await acceptContract(request, origin);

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

test("com sessão, o detalhe mostra o CTA de interesse", async ({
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
    await expect(
      page.getByRole("heading", { name: "Contactar esta empresa" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Tenho interesse" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("heading", { name: "Propor um negócio" }),
    ).toBeVisible();

    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(dialog).toBeHidden();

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

test("o mercado alterna entre ofertas e necessidades e mantém o histórico", async ({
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

    const header = page.locator("header").first();
    await expect(
      header.getByRole("link", { name: "Mercado", exact: true }),
    ).toBeVisible();
    await expect(
      header.getByRole("link", { name: "Como funciona", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole("tab", { name: "Para ti" })).toHaveCount(0);

    const main = page.getByRole("main");
    const offers = main
      .getByRole("link", { name: "Ofertas", exact: true })
      .first();
    const needs = main
      .getByRole("link", { name: "Necessidades", exact: true })
      .first();

    await expect(offers).toBeVisible();
    await expect(page.getByRole("tab")).toHaveCount(0);

    await needs.click();
    await expect(page).toHaveURL(/\/pt\/market\?tab=needs$/);

    await offers.click();
    await expect(page).toHaveURL(/\/pt\/market\?tab=offers$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/pt\/market\?tab=needs$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/pt\/market$/);

    await offers.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/pt\/market\?tab=offers$/);

    await needs.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/pt\/market\?tab=needs$/);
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

test("os perfis de empresa exigem sessão e mostram a empresa por identificar", async ({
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
    await expect(
      memberPage.getByRole("heading", { name: "Empresa por identificar" }),
    ).toBeVisible();
    await expect(
      memberPage.getByRole("heading", { name: "Correspondências" }),
    ).toHaveCount(0);

    await visitor.close();
  } finally {
    await publisher.close();
  }
});
