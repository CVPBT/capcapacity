import { expect, test } from "@playwright/test";

test("uma rota protegida preserva o destino no login", async ({ page }) => {
  await page.goto("/pt/account");

  await expect(page).toHaveURL(/\/pt\/sign-in\?next=%2Fpt%2Faccount$/);
  await expect(
    page.getByRole("heading", { name: "Entrar" }),
  ).toBeVisible();
});
