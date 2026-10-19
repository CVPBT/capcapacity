import { describe, expect, it } from "vitest";
import { appRouter } from "./root";
import type { Context } from "./trpc";

function buildContext(overrides: Partial<Context>): Context {
  return {
    db: {} as Context["db"],
    session: null,
    headers: new Headers(),
    locale: "pt",
    activeOrganizationId: null,
    membership: null,
    ...overrides,
  };
}

const session = {
  session: { id: "session-1", activeOrganizationId: "org-1" },
  user: { id: "user-1", email: "a@example.com", name: "A", locale: "pt" },
} as unknown as Context["session"];

describe("isolamento entre organizações", () => {
  it("nega acesso sem sessão", async () => {
    const caller = appRouter.createCaller(buildContext({}));

    await expect(caller.me.get()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("nega quando o utilizador não é membro da organização ativa", async () => {
    // A organização ativa vem da sessão, mas o utilizador não tem associação:
    // o `organizationProcedure` tem de recusar (nunca confiar no cliente).
    const caller = appRouter.createCaller(
      buildContext({
        session,
        activeOrganizationId: "org-1",
        membership: null,
      }),
    );

    await expect(caller.organization.profile()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("nega edição do perfil a um papel sem permissão (viewer)", async () => {
    const caller = appRouter.createCaller(
      buildContext({
        session,
        activeOrganizationId: "org-1",
        membership: { id: "member-1", role: "viewer" },
      }),
    );

    await expect(
      caller.organization.updateProfile({ description: "tentativa" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("nega criação de oferta a um viewer", async () => {
    const caller = appRouter.createCaller(
      buildContext({
        session,
        activeOrganizationId: "org-1",
        membership: { id: "member-1", role: "viewer" },
      }),
    );

    await expect(
      caller.offer.create({ categoryId: "cat-1", title: "Oferta de teste" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
