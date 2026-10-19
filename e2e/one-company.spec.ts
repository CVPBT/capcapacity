import { expect, test } from "@playwright/test";

test("um utilizador só pode criar uma empresa", async ({
  context,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";
  const suffix = Date.now();

  const signUp = await context.request.post(
    `${origin}/api/auth/sign-up/email`,
    {
      headers: { Origin: origin },
      data: {
        name: "E2E One",
        email: `e2e-one-${suffix}@example.com`,
        password: "password123",
        locale: "pt",
      },
    },
  );
  expect(signUp.ok()).toBeTruthy();

  const first = await context.request.post(
    `${origin}/api/auth/organization/create`,
    {
      headers: { Origin: origin },
      data: { name: "Primeira", slug: `one-${suffix}` },
    },
  );
  expect(first.ok()).toBeTruthy();

  const second = await context.request.post(
    `${origin}/api/auth/organization/create`,
    {
      headers: { Origin: origin },
      data: { name: "Segunda", slug: `one2-${suffix}` },
    },
  );
  expect(second.ok()).toBeFalsy();
  expect(second.status()).toBe(403);
});

test("quem já tem empresa não pode aceitar um convite", async ({
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? "http://localhost:3001";
  const suffix = Date.now();

  const contextA = await browser.newContext();
  const contextB = await browser.newContext();

  try {
    // A: conta + empresa.
    await contextA.request.post(`${origin}/api/auth/sign-up/email`, {
      headers: { Origin: origin },
      data: {
        name: "A",
        email: `e2e-one-owner-${suffix}@example.com`,
        password: "password123",
        locale: "pt",
      },
    });
    const organization = await contextA.request.post(
      `${origin}/api/auth/organization/create`,
      {
        headers: { Origin: origin },
        data: { name: "Empresa A", slug: `one-owner-${suffix}` },
      },
    );
    expect(organization.ok()).toBeTruthy();

    // B: conta + empresa própria.
    await contextB.request.post(`${origin}/api/auth/sign-up/email`, {
      headers: { Origin: origin },
      data: {
        name: "B",
        email: `e2e-one-member-${suffix}@example.com`,
        password: "password123",
        locale: "pt",
      },
    });
    const organizationB = await contextB.request.post(
      `${origin}/api/auth/organization/create`,
      {
        headers: { Origin: origin },
        data: { name: "Empresa B", slug: `one-member-${suffix}` },
      },
    );
    expect(organizationB.ok()).toBeTruthy();

    // A convida B; B já tem empresa → aceitação bloqueada.
    const invite = await contextA.request.post(
      `${origin}/api/auth/organization/invite-member`,
      {
        headers: { Origin: origin },
        data: { email: `e2e-one-member-${suffix}@example.com`, role: "member" },
      },
    );
    expect(invite.ok()).toBeTruthy();

    const invitation = (await invite.json()) as { id: string };
    const accept = await contextB.request.post(
      `${origin}/api/auth/organization/accept-invitation`,
      {
        headers: { Origin: origin },
        data: { invitationId: invitation.id },
      },
    );

    expect(accept.ok()).toBeFalsy();
    expect(accept.status()).toBe(400);
  } finally {
    await contextA.close();
    await contextB.close();
  }
});
