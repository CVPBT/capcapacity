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

async function getCategoryId(
  request: APIRequestContext,
  origin: string,
  slug: string,
) {
  const response = await request.get(
    `${origin}/api/trpc/category.list?batch=1&input=%7B%220%22%3A%7B%22json%22%3Anull%7D%7D`,
  );
  expect(response.ok()).toBeTruthy();

  const categories = (await response.json()) as CategoryResponse;
  const category = categories[0]?.result.data.json.find(
    (entry) => entry.slug === slug,
  );
  expect(category).toBeDefined();

  return category?.id ?? "";
}

async function getCncCategoryId(request: APIRequestContext, origin: string) {
  return getCategoryId(request, origin, "producao-cnc");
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

  await page.getByLabel("Categoria", { exact: true }).selectOption({
    label: "Produção CNC",
  });
  await page.getByLabel("Título").fill(title);

  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Continuar" }).click();

  await page.getByLabel("Tipo de produção").fill("CNC");
  await page.getByLabel("Materiais").fill("steel, aluminium");
  await page.getByLabel("Capacidade mensal").fill("12000");

  await page.getByRole("button", { name: "Continuar" }).click();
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
  await expect(page.getByText("Em pausa", { exact: true })).toBeVisible();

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

  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Continuar" }).click();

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

test("publicar Armazenagem com opções, condições e preview", async ({
  page,
  context,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3000";
  const suffix = uniqueSuffix();
  const title = `Armazém E2E ${suffix}`;

  await setupCompany(context.request, origin, suffix);

  await page.goto("/pt/company/offers/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Categoria", { exact: true }).selectOption({
    label: "Armazenagem",
  });
  await page.getByLabel("Título").fill(title);

  await page.getByRole("button", { name: "Continuar" }).click();

  await page.getByLabel("Tipo de disponibilidade").selectOption("FROM_DATE");
  await page.getByLabel("Disponível desde").fill("2027-03-15");
  await page.getByLabel("Disponível até (opcional)").fill("2027-06-30");

  await page.getByRole("button", { name: "Continuar" }).click();

  // A unidade é sugerida quando o tipo é Paletes, sem substituir um valor já
  // escolhido pelo utilizador.
  await page.getByLabel("Tipo de armazenagem").selectOption("Paletes");
  await expect(page.getByLabel("Unidade de capacidade")).toHaveValue(
    "lugares de palete",
  );

  await page
    .getByLabel("Tipo de armazenagem")
    .selectOption("Temperatura controlada");
  await page.getByLabel("Unidade de capacidade").selectOption("m²");
  await page.getByLabel("Capacidade disponível").fill("500");

  // Os campos de intervalo só existem depois de marcar temperatura controlada.
  await expect(page.getByLabel("Temperatura mínima suportada")).toHaveCount(0);
  await page.getByLabel("Temperatura controlada").check();
  await page.getByLabel("Temperatura mínima suportada").fill("-18");
  await page.getByLabel("Temperatura máxima suportada").fill("4");
  await page.getByLabel("ISO 9001").check();

  await page.getByRole("button", { name: "Continuar" }).click();

  const preview = page.locator("aside").filter({ hasText: "Pré-visualização" });
  await expect(preview.getByText("Capacidade disponível")).toBeVisible();
  await expect(preview.getByText("Temperatura mínima suportada")).toBeVisible();
  await expect(preview.getByText("500", { exact: true })).toBeVisible();
  await expect(preview.getByText("m²", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Publicar" }).click();

  await expect(page).toHaveURL(/\/pt\/company\/offers$/);
  const publishedRow = page.locator("main li").filter({ hasText: title });
  await expect(publishedRow).toBeVisible();

  const editLink = publishedRow.getByRole("link", { name: "Editar" });
  const editHref = await editLink.getAttribute("href");
  const offerId = editHref?.match(/\/offers\/([^/]+)\/edit/)?.[1];
  expect(offerId).toBeTruthy();

  await editLink.click();
  await expect(page.getByLabel("Tipo de disponibilidade")).toHaveValue(
    "FROM_DATE",
  );
  await expect(page.getByLabel("Disponível desde")).toHaveValue("2027-03-15");
  await expect(page.getByLabel("Disponível até (opcional)")).toHaveValue(
    "2027-06-30",
  );

  await page.goto(`/pt/offers/${offerId}`);
  await expect(
    page.getByText("De 15/03/2027 até 30/06/2027").first(),
  ).toBeVisible();
});

test("o limite aparece na gestão, não nos detalhes nem na escolha da publicação", async ({
  page,
  context,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3000";
  const suffix = uniqueSuffix();

  await setupCompany(context.request, origin, suffix);
  await page.goto("/pt/company/profile");
  const companySummary = page.locator("aside");
  for (const label of [
    "Ofertas ativas",
    "Necessidades ativas",
    "Correspondências",
    "Membros",
  ]) {
    await expect(companySummary.getByText(label, { exact: true })).toHaveCount(
      0,
    );
  }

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

  await page.goto("/pt/company/publish");
  await expect(page.getByText("3/3 publicações")).toHaveCount(0);

  await page.goto("/pt/company/offers/new");
  await expect(
    page.getByRole("link", { name: "Arquivar uma publicação" }),
  ).toBeVisible();
});
