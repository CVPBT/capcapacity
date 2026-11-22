import { expect, test } from "@playwright/test";

test("liveness e readiness distinguem processo de base de dados", async ({
  request,
}) => {
  const live = await request.get("/api/health/live");
  expect(live.status()).toBe(200);
  await expect(live.json()).resolves.toMatchObject({
    status: "ok",
    checks: { process: "ok" },
  });

  const ready = await request.get("/api/health/ready");
  expect(ready.status()).toBe(200);
  await expect(ready.json()).resolves.toMatchObject({
    status: "ok",
    checks: { database: "ok" },
  });

  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  await expect(health.json()).resolves.toMatchObject({
    status: "ok",
    checks: { database: "ok" },
  });
});

test("a CSP não bloqueia a hidratação da página inicial", async ({ page }) => {
  const cspErrors: string[] = [];

  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /content security policy|refused to (load|execute|apply)/i.test(
        message.text(),
      )
    ) {
      cspErrors.push(message.text());
    }
  });

  await page.goto("/pt");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt");
  await page.waitForLoadState("networkidle");

  expect(cspErrors).toEqual([]);
});

test("respostas têm os cabeçalhos de segurança e não anunciam o Next", async ({
  request,
}) => {
  const response = await request.get("/pt");
  const headers = response.headers();

  expect(response.ok()).toBeTruthy();
  expect(headers["x-powered-by"]).toBeUndefined();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("camera=()");

  const csp = headers["content-security-policy"] ?? "";
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("form-action 'self'");
  expect(csp).toContain("img-src 'self' data: blob:");
});
