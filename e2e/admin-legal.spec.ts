import { expect, test } from "@playwright/test";

test("páginas legais e ajuda são públicas, em pt e en", async ({
  page,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3000";

  const privacy = await page.goto(`${origin}/pt/legal/privacidade`);
  expect(privacy?.status()).toBe(200);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Política de privacidade",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Cookies e analytics" }),
  ).toBeVisible();

  const terms = await page.goto(`${origin}/en/legal/terms`);
  expect(terms?.status()).toBe(200);
  await expect(
    page.getByRole("heading", { level: 1, name: "Terms of use" }),
  ).toBeVisible();

  const help = await page.goto(`${origin}/pt/help`);
  expect(help?.status()).toBe(200);
  await expect(
    page.getByRole("heading", { level: 1, name: "Como podemos ajudar?" }),
  ).toBeVisible();
  await expect(
    page.getByText("Como funcionam as correspondências?"),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /apoio@capcapacity\.pt/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /privacidade@capcapacity\.pt/ }),
  ).toBeVisible();
});

test("o footer público liga a legal e ajuda", async ({ page, baseURL }) => {
  const origin = baseURL ?? "http://localhost:3000";

  await page.goto(`${origin}/pt/legal/privacidade`);
  const footerLegal = page.getByRole("navigation", { name: "Legal" });
  await footerLegal.getByRole("link", { name: "Termos", exact: true }).click();
  await expect(page).toHaveURL(`${origin}/pt/legal/termos`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Termos de utilização" }),
  ).toBeVisible();

  const footerPlatform = page.getByRole("navigation", { name: "Plataforma" });
  await footerPlatform
    .getByRole("link", { name: "Ajuda", exact: true })
    .click();
  await expect(page).toHaveURL(`${origin}/pt/help`);
});

test("um utilizador normal recebe 404 em /admin", async ({
  page,
  context,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3000";
  const email = `e2e-admin-denied-${Date.now()}@example.com`;

  const signUp = await context.request.post(
    `${origin}/api/auth/sign-up/email`,
    {
      headers: { Origin: origin },
      data: {
        name: "E2E Admin Denied",
        email,
        password: "password123",
        locale: "pt",
      },
    },
  );
  expect(signUp.ok()).toBeTruthy();

  const response = await page.goto(`${origin}/pt/admin`);
  expect(response?.status()).toBe(404);
  await expect(page.getByText("E2E Admin Denied")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Painel da plataforma" }),
  ).toHaveCount(0);
});
