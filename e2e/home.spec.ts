import { expect, test } from "@playwright/test";

test("a raiz da app redireciona para o login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/(pt|en)\/sign-in$/);
});

test("serve pt e en com o atributo lang correto", async ({ page }) => {
  await page.goto("/pt/sign-in");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt");

  await page.goto("/en/sign-in");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("o health check responde ok", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBeTruthy();
  await expect(response.json()).resolves.toMatchObject({ status: "ok" });
});
