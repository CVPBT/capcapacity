import { expect, test } from "@playwright/test";

test("a equipa renderiza membros sem erros de runtime", async ({
  page,
  context,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";
  const email = `e2e-team-${Date.now()}@example.com`;

  // Cria conta + empresa via API (o cookie fica no contexto do browser).
  const signUp = await context.request.post(
    `${origin}/api/auth/sign-up/email`,
    {
      headers: { Origin: origin },
      data: { name: "E2E Team", email, password: "password123", locale: "pt" },
    },
  );
  expect(signUp.ok()).toBeTruthy();

  const createOrganization = await context.request.post(
    `${origin}/api/auth/organization/create`,
    {
      headers: { Origin: origin },
      data: { name: "E2E Empresa", slug: `e2e-${Date.now()}` },
    },
  );
  expect(createOrganization.ok()).toBeTruthy();

  const organization = (await createOrganization.json()) as { id: string };

  // Define explicitamente a organização ativa (como o onboarding faz).
  const setActive = await context.request.post(
    `${origin}/api/auth/organization/set-active`,
    {
      headers: { Origin: origin },
      data: { organizationId: organization.id },
    },
  );
  expect(setActive.ok()).toBeTruthy();

  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/pt/equipa");

  await expect(page.getByRole("heading", { name: "Equipa" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Membros" })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();

  expect(errors).toEqual([]);
});
