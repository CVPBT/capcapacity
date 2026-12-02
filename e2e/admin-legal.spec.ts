import { expect, test } from "@playwright/test";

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
