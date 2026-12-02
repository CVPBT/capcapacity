import { expect, test } from "@playwright/test";

test("a homepage comunica o produto sem expor o mercado", async ({ page }) => {
  await page.goto("/pt");

  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Ligamos capacidade livre a quem precisa dela.",
    }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "A CapCapacity aproxima empresas com máquinas, espaço ou equipamento disponível das que precisam de produzir, armazenar ou operar.",
    ),
  ).toBeVisible();
  await expect(
    page.locator("header").getByRole("link", { name: "Mercado", exact: true }),
  ).toHaveCount(0);
  await expect(
    page
      .locator("header")
      .getByRole("link", { name: "Criar conta", exact: true }),
  ).toBeVisible();

  await page
    .getByRole("link", { name: "Como funciona", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/pt#how-it-works$/);
  await expect(
    page.getByRole("heading", {
      name: "Da capacidade livre à correspondência",
    }),
  ).toBeVisible();
});

test("a página de login foca o formulário, sem painel lateral", async ({
  page,
}) => {
  await page.goto("/pt/sign-in");

  await expect(
    page.getByRole("heading", { level: 1, name: "Entrar" }),
  ).toBeVisible();
  await expect(page.locator("aside")).toHaveCount(0);
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.locator("#password")).toBeVisible();
});
