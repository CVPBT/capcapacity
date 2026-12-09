import { expect, test } from "@playwright/test";

test("uma rota protegida preserva o destino no login", async ({ page }) => {
  await page.goto("/pt/account");

  await expect(page).toHaveURL(/\/pt\/sign-in\?next=%2Faccount$/);
  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
});

test("quem já tem sessão e empresa não vê as páginas de auth", async ({
  context,
  page,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3000";
  const suffix = Date.now();

  const signUp = await context.request.post(
    `${origin}/api/auth/sign-up/email`,
    {
      headers: { Origin: origin },
      data: {
        name: "E2E Auth Redirect",
        email: `e2e-auth-redirect-${suffix}@example.com`,
        password: "password123",
        locale: "pt",
      },
    },
  );
  expect(signUp.ok()).toBeTruthy();

  const organization = await context.request.post(
    `${origin}/api/auth/organization/create`,
    {
      headers: { Origin: origin },
      data: { name: "Empresa Auth Redirect", slug: `auth-redirect-${suffix}` },
    },
  );
  expect(organization.ok()).toBeTruthy();

  await page.goto("/pt/sign-up");
  await expect(page).toHaveURL(/\/pt\/company$/);

  await page.goto("/pt/sign-in");
  await expect(page).toHaveURL(/\/pt\/company$/);
});
