import { expect, test } from "@playwright/test";

test("tRPC rejeita mutações de origens não confiáveis", async ({
  request,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";

  const response = await request.post(
    `${origin}/api/trpc/offer.create?batch=1`,
    {
      headers: { Origin: "https://evil.example" },
      data: { "0": { json: { categoryId: "x", title: "tentativa" } } },
    },
  );

  expect(response.status()).toBe(403);
});

test("tRPC aceita a origem da app (e devolve não autorizado sem sessão)", async ({
  request,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";

  const response = await request.post(
    `${origin}/api/trpc/offer.create?batch=1`,
    {
      headers: { Origin: origin },
      data: { "0": { json: { categoryId: "x", title: "tentativa" } } },
    },
  );

  expect(response.status()).not.toBe(403);
});
