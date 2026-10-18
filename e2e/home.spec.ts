import { expect, test } from "@playwright/test";

test("a raiz redireciona para um locale suportado", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/(pt|en)$/);
});

test("serve pt e en com o atributo lang correto", async ({ page }) => {
  await page.goto("/pt");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt");

  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("o health check responde ok", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBeTruthy();
  await expect(response.json()).resolves.toMatchObject({ status: "ok" });
});
