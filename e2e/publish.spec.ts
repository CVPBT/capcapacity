import { type APIRequestContext, expect, test } from "@playwright/test";

type CategoryResponse = Array<{
  result: {
    data: {
      json: Array<{ id: string; slug: string }>;
    };
  };
}>;

type MutationResponse = Array<{
  result?: { data?: { json?: { id?: string } } };
}>;

function uniqueSuffix() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function setupCompany(
  request: APIRequestContext,
  origin: string,
  suffix: string,
) {
  const email = `e2e-publish-${suffix}@example.com`;

  const signUp = await request.post(`${origin}/api/auth/sign-up/email`, {
    headers: { Origin: origin },
    data: {
      name: "E2E Publish",
      email,
      password: "password123",
      locale: "pt",
    },
  });
  expect(signUp.ok()).toBeTruthy();

  const organization = await request.post(
    `${origin}/api/auth/organization/create`,
    {
      headers: { Origin: origin },
      data: {
        name: `E2E Publish ${suffix}`,
        slug: `e2e-publish-${suffix}`,
      },
    },
  );
  expect(organization.ok()).toBeTruthy();
  const payload = (await organization.json()) as { id: string };

  const setActive = await request.post(
    `${origin}/api/auth/organization/set-active`,
    {
      headers: { Origin: origin },
      data: { organizationId: payload.id },
    },
  );
  expect(setActive.ok()).toBeTruthy();

  return payload.id;
}

async function getCncCategoryId(request: APIRequestContext, origin: string) {
  const response = await request.get(
    `${origin}/api/trpc/category.list?batch=1&input=%7B%220%22%3A%7B%22json%22%3Anull%7D%7D`,
  );
  expect(response.ok()).toBeTruthy();

  const categories = (await response.json()) as CategoryResponse;
  const cnc = categories[0]?.result.data.json.find(
    (category) => category.slug === "producao-cnc",
  );
  expect(cnc).toBeDefined();

  return cnc?.id ?? "";
}

async function createOffer(
  request: APIRequestContext,
  origin: string,
  args: {
    categoryId: string;
    title: string;
    status: "DRAFT" | "ACTIVE" | "PAUSED";
  },
) {
  const response = await request.post(
    `${origin}/api/trpc/offer.create?batch=1`,
    {
      headers: { Origin: origin },
      data: {
        "0": {
          json: {
            categoryId: args.categoryId,
            title: args.title,
            description: "Publicação criada pelo teste E2E de publicação.",
            attributes: {
              productionType: "CNC",
              materials: ["steel"],
              monthlyCapacity: 12_000,
            },
            status: args.status,
          },
        },
      },
    },
  );
  expect(response.ok()).toBeTruthy();

  const payload = (await response.json()) as MutationResponse;
  const id = payload[0]?.result?.data?.json?.id;
  expect(id).toBeTruthy();

  return id as string;
}

test("criar oferta, arquivar com confirmação e ficar em leitura", async ({
  page,
  context,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3000";
  const suffix = uniqueSuffix();
  const title = `Oferta E2E arquivar ${suffix}`;

  await setupCompany(context.request, origin, suffix);

  await page.goto("/pt/company/offers/new");
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("heading", { name: "Nova oferta" }),
  ).toBeVisible();
  await expect(page.getByText("0/3 publicações")).toBeVisible();

  await page.getByLabel("Categoria", { exact: true }).selectOption({
    label: "Produção CNC",
  });
  await page.getByLabel("Título").fill(title);
  await page.getByLabel("Tipo de produção").fill("CNC");
  await page.getByLabel("Materiais").fill("steel, aluminium");
  await page.getByLabel("Capacidade mensal").fill("12000");
  await page.getByLabel("Estado").selectOption("ACTIVE");

  await page.getByRole("button", { name: "Publicar" }).click();

  await expect(page).toHaveURL(/\/pt\/company\/offers$/);
  const row = page.locator("main li").filter({ hasText: title });
  await expect(row).toBeVisible();
  await expect(row.getByText("Publicado")).toBeVisible();

  await row.getByRole("button", { name: "Arquivar" }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(title);
  await expect(dialog).toContainText("liberta quota do plano gratuito");

  // O clique em “Arquivar” abre a confirmação; ainda não alterou o estado.
  await expect(row.getByText("Publicado")).toBeVisible();

  await dialog.getByRole("button", { name: "Arquivar publicação" }).click();

  await expect(dialog).toBeHidden();
  await expect(row.getByText("Arquivado")).toBeVisible();
  await expect(row.getByText("Apenas leitura")).toBeVisible();
  await expect(row.getByRole("link", { name: "Editar" })).toHaveCount(0);
});

test("editar uma publicação em pausa mostra Em pausa e guarda", async ({
  page,
  context,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3000";
  const suffix = uniqueSuffix();
  const title = `Oferta E2E pausada ${suffix}`;

  await setupCompany(context.request, origin, suffix);
  const categoryId = await getCncCategoryId(context.request, origin);
  const id = await createOffer(context.request, origin, {
    categoryId,
    title,
    status: "PAUSED",
  });

  await page.goto(`/pt/company/offers/${id}/edit`);
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByRole("heading", { name: "Editar oferta" }),
  ).toBeVisible();

  const status = page.getByLabel("Estado");
  await expect(status).toHaveValue("PAUSED");
  await expect(status.locator("option:checked")).toHaveText("Em pausa");

  const updatedTitle = `${title} atualizada`;
  await page.getByLabel("Título").fill(updatedTitle);
  await page.getByRole("button", { name: "Guardar alterações" }).click();

  await expect(page).toHaveURL(/\/pt\/company\/offers$/);
  const row = page.locator("main li").filter({ hasText: updatedTitle });
  await expect(row).toBeVisible();
  await expect(row.getByText("Em pausa")).toBeVisible();
});

test("atributo obrigatório em falta mostra erro acessível e foca o campo", async ({
  page,
  context,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3000";
  const suffix = uniqueSuffix();

  await setupCompany(context.request, origin, suffix);

  await page.goto("/pt/company/offers/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Categoria", { exact: true }).selectOption({
    label: "Produção CNC",
  });
  const titleInput = page.getByLabel("Título");
  await titleInput.fill(`Oferta E2E validação ${suffix}`);
  await expect(titleInput).toHaveValue(`Oferta E2E validação ${suffix}`);

  await page.getByRole("button", { name: "Guardar rascunho" }).click();

  // O foco vai para o primeiro atributo obrigatório na ordem da categoria;
  // não fixar o teste a um atributo específico.
  const firstInvalid = page.locator('[aria-invalid="true"]').first();
  await expect(firstInvalid).toBeFocused();
  await expect(firstInvalid).toHaveAttribute("required", "");

  const describedBy = await firstInvalid.getAttribute("aria-describedby");
  expect(describedBy).toBeTruthy();
  await expect(page.locator(`#${describedBy}`)).toHaveText(
    "Campo obrigatório.",
  );

  await expect(page).toHaveURL(/\/pt\/company\/offers\/new$/);
});

test("a quota mostra 3/3 e uma CTA para arquivar quando está cheia", async ({
  page,
  context,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3000";
  const suffix = uniqueSuffix();

  await setupCompany(context.request, origin, suffix);
  const categoryId = await getCncCategoryId(context.request, origin);

  for (let index = 1; index <= 3; index += 1) {
    await createOffer(context.request, origin, {
      categoryId,
      title: `Oferta E2E quota ${index} ${suffix}`,
      status: "DRAFT",
    });
  }

  await page.goto("/pt/company/offers");
  await expect(page.getByText("3/3 publicações")).toBeVisible();

  await page.goto("/pt/company/offers/new");
  await expect(page.getByText("3/3 publicações")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Arquivar uma publicação" }),
  ).toBeVisible();
});
