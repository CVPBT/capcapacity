import { expect, type Page, test } from "@playwright/test";

test.setTimeout(60_000);

// Em dev, o HTML chega antes da hidratação. Um clique demasiado cedo seria
// tratado como um submit nativo; esperar pelas props React evita a corrida.
async function waitForHydration(page: Page) {
  await page.waitForFunction(() => {
    const form = document.querySelector("form");

    return Boolean(
      form && Object.keys(form).some((key) => key.startsWith("__reactProps$")),
    );
  });
}

test("quem não tem sessão começa no passo da conta", async ({ page }) => {
  await page.goto("/pt/onboarding");
  await expect(page).toHaveURL(/\/pt\/onboarding\/conta$/);
  await expect(
    page.getByRole("heading", { name: "Crie a sua conta" }),
  ).toBeVisible();

  await page.goto("/pt/sign-up");
  await expect(page).toHaveURL(/\/pt\/onboarding\/conta$/);
});

test("o onboarding mantém os dados ao voltar entre passos", async ({
  page,
}) => {
  const suffix = Date.now();
  const email = `e2e-onboarding-${suffix}@example.com`;
  const companyName = `Empresa Onboarding ${suffix}`;

  await page.goto("/pt/onboarding/conta");
  await waitForHydration(page);

  await page.getByLabel("Nome").fill("E2E Onboarding");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Palavra-passe", { exact: true }).fill("password123");
  await page.getByRole("button", { name: "Continuar" }).click();

  await expect(page).toHaveURL(/\/pt\/onboarding\/empresa$/);
  await expect(
    page.getByRole("heading", { name: "A sua empresa" }),
  ).toBeVisible();
  await waitForHydration(page);

  await page.getByLabel("Nome da empresa").fill(companyName);
  await page.getByLabel("Número de colaboradores").selectOption("11-50");
  await page.getByLabel("Localização").selectOption("Porto");
  await page.getByLabel("Website").fill("https://example.com");
  await page.getByLabel("Descrição").fill("Descrição de teste.");

  // Antes de criar a empresa, voltar à conta e regressar tem de manter o
  // formulário por submeter (rascunho local).
  await page.getByRole("button", { name: "Voltar" }).click();
  await expect(page).toHaveURL(/\/pt\/onboarding\/conta$/);
  await page.getByRole("button", { name: "Continuar para a empresa" }).click();
  await expect(page).toHaveURL(/\/pt\/onboarding\/empresa$/);
  await expect(page.getByLabel("Nome da empresa")).toHaveValue(companyName);
  await expect(page.getByLabel("Descrição")).toHaveValue("Descrição de teste.");
  await waitForHydration(page);

  await page.getByRole("button", { name: "Guardar e continuar" }).click();

  await expect(page).toHaveURL(/\/pt\/onboarding\/objetivo$/);
  await expect(
    page.getByRole("heading", { name: "Por onde quer começar?" }),
  ).toBeVisible();

  // Um refresh não perde o passo nem a empresa.
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Por onde quer começar?" }),
  ).toBeVisible();

  // Voltar à empresa: os dados vêm do servidor, não de um formulário vazio.
  await page.getByRole("button", { name: "Voltar à empresa" }).click();
  await expect(page).toHaveURL(/\/pt\/onboarding\/empresa$/);
  await expect(page.getByLabel("Nome da empresa")).toHaveValue(companyName);
  await expect(page.getByLabel("Localização")).toHaveValue("Porto");
  await expect(page.getByLabel("Descrição")).toHaveValue("Descrição de teste.");

  // Voltar à conta: mostra o resumo, não um formulário de registo vazio.
  await page.getByRole("button", { name: "Voltar" }).click();
  await expect(page).toHaveURL(/\/pt\/onboarding\/conta$/);
  await expect(page.getByText(email)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "A sua conta está criada" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Continuar para o objetivo" }).click();
  await expect(page).toHaveURL(/\/pt\/onboarding\/objetivo$/);
});
