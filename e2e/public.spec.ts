import { expect, test } from "@playwright/test";

type CategoryResponse = Array<{
  result: {
    data: {
      json: Array<{
        id: string;
        slug: string;
        attributeDefinitions: unknown[];
      }>;
    };
  };
}>;

test("página pública de ofertas lista e abre o detalhe", async ({
  page,
  context,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";
  const email = `e2e-public-${Date.now()}@example.com`;

  const signUp = await context.request.post(
    `${origin}/api/auth/sign-up/email`,
    {
      headers: { Origin: origin },
      data: {
        name: "E2E Public",
        email,
        password: "password123",
        locale: "pt",
      },
    },
  );
  expect(signUp.ok()).toBeTruthy();

  const createOrganization = await context.request.post(
    `${origin}/api/auth/organization/create`,
    {
      headers: { Origin: origin },
      data: { name: "E2E Public Empresa", slug: `e2e-public-${Date.now()}` },
    },
  );
  expect(createOrganization.ok()).toBeTruthy();

  // Categoria "produção CNC" (id via tRPC).
  const categoriesResponse = await context.request.get(
    `${origin}/api/trpc/category.list?batch=1&input=%7B%220%22%3A%7B%22json%22%3Anull%7D%7D`,
  );
  const categories = (await categoriesResponse.json()) as CategoryResponse;
  const cnc = categories[0]?.result.data.json.find(
    (category) => category.slug === "producao-cnc",
  );
  expect(cnc).toBeDefined();

  const title = `Oferta pública ${Date.now()}`;

  const createOffer = await context.request.post(
    `${origin}/api/trpc/offer.create?batch=1`,
    {
      data: {
        "0": {
          json: {
            categoryId: cnc?.id,
            title,
            attributes: {
              productionType: "CNC",
              materials: ["steel"],
              monthlyCapacity: 12000,
            },
            status: "ACTIVE",
          },
        },
      },
    },
  );
  expect(createOffer.ok()).toBeTruthy();

  await page.goto("/pt/offers");
  const listingLink = page.getByRole("link", { name: title, exact: true });
  await expect(listingLink).toBeVisible();

  await listingLink.click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("CNC", { exact: true }).first()).toBeVisible();
});
