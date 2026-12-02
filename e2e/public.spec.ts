import { expect, test } from "@playwright/test";

test("a app não serve a landing pública", async ({ page }) => {
  await page.goto("/pt");

  await expect(page).toHaveURL(/\/pt\/sign-in$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Entrar" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Ligamos capacidade livre a quem precisa dela.",
    }),
  ).toHaveCount(0);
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
