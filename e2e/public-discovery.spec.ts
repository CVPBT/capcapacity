import { type APIRequestContext, expect, test } from "@playwright/test";
import { acceptContract } from "./helpers";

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
  await acceptContract(request, origin);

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

test("um visitante não acede ao mercado nem ao detalhe sem sessão", async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";
  const suffix = String(Date.now());
  const title = `Oferta pública E2E ${suffix}`;
  const publisher = await browser.newContext();
  const member = await browser.newContext();

  try {
    const listing = await createPublishedListing(publisher.request, origin, {
      suffix,
      title,
      status: "ACTIVE",
    });

    // Contexto novo = sem cookie de sessão.
    const visitor = await browser.newContext();
    const page = await visitor.newPage();

    await page.goto("/pt/market?tab=offers");
    await expect(page).toHaveURL(
      /\/pt\/sign-in\?next=%2Fmarket%3Ftab%3Doffers$/,
    );
    await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();

    await page.goto(`/pt/offers/${listing.id}`);
    await expect(page).toHaveURL(
      new RegExp(`/pt/sign-in\\?next=%2Foffers%2F${listing.id}$`),
    );

    await visitor.close();

    // O mercado exclui as publicações da própria empresa. Para ver a oferta
    // do publisher, usamos outra empresa autenticada (com contrato ativo).
    await createPublishedListing(member.request, origin, {
      suffix: `member-${suffix}`,
      title: `Oferta membro E2E ${suffix}`,
      status: "DRAFT",
    });

    const memberPage = await member.newPage();
    await memberPage.goto("/pt/market?tab=offers");
    await expect(
      memberPage.getByRole("heading", { name: "Mercado de capacidade" }),
    ).toBeVisible();
    const listingLink = memberPage.getByRole("link", {
      name: title,
      exact: true,
    });
    await expect(listingLink).toBeVisible();
    await listingLink.click();
    await expect(
      memberPage.getByRole("heading", { name: title }),
    ).toBeVisible();
  } finally {
    await member.close();
    await publisher.close();
  }
});

test("a pesquisa do mercado rejeita pedidos sem sessão", async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";
  const visitor = await browser.newContext();
  const input = encodeURIComponent(
    JSON.stringify({ 0: { json: { kind: "offer", q: "torneamento" } } }),
  );

  try {
    const response = await visitor.request.get(
      `${origin}/api/trpc/search.listings?batch=1&input=${input}`,
    );
    expect(response.status()).toBe(401);
  } finally {
    await visitor.close();
  }
});

test("uma oferta DRAFT não aparece no mercado autenticado", async ({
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

    const page = await publisher.newPage();

    await page.goto(`/pt/market?tab=offers&q=${encodeURIComponent(nonce)}`);
    await expect(page.getByText("Sem resultados para mostrar")).toBeVisible();
    await expect(
      page.getByRole("link", { name: title, exact: true }),
    ).toHaveCount(0);
  } finally {
    await publisher.close();
  }
});
