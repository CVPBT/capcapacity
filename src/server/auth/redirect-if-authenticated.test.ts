import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSessionMock, redirectMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  redirectMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    redirectMock(path);
    throw new Error("NEXT_REDIRECT");
  },
}));

vi.mock("./session", () => ({
  getSession: getSessionMock,
}));

import { redirectIfAuthenticated } from "./redirect-if-authenticated";

describe("redirectIfAuthenticated", () => {
  beforeEach(() => {
    getSessionMock.mockReset();
    redirectMock.mockClear();
  });

  it("não faz nada sem sessão", async () => {
    getSessionMock.mockResolvedValue(null);

    await redirectIfAuthenticated("pt", "/account");

    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("segue um next interno e localizado", async () => {
    getSessionMock.mockResolvedValue({ user: { id: "user-1" } });

    await expect(
      redirectIfAuthenticated("pt", "/accept-invitation/abc"),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(redirectMock).toHaveBeenCalledWith("/pt/accept-invitation/abc");
  });

  it("não duplica um locale já presente no next", async () => {
    getSessionMock.mockResolvedValue({ user: { id: "user-1" } });

    await expect(
      redirectIfAuthenticated("pt", "/pt/company?tab=offers"),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(redirectMock).toHaveBeenCalledWith("/pt/company?tab=offers");
  });

  it("ignora next para outra rota de autenticação", async () => {
    getSessionMock.mockResolvedValue({ user: { id: "user-1" } });

    await expect(
      redirectIfAuthenticated("pt", "/pt/sign-up?next=%2Fcompany"),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(redirectMock).toHaveBeenCalledWith("/pt/post-login");
  });

  it("ignora next externo e usa o post-login", async () => {
    getSessionMock.mockResolvedValue({ user: { id: "user-1" } });

    await expect(
      redirectIfAuthenticated("pt", "https://evil.example"),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(redirectMock).toHaveBeenCalledWith("/pt/post-login");
  });

  it("sem next usa o post-login", async () => {
    getSessionMock.mockResolvedValue({ user: { id: "user-1" } });

    await expect(redirectIfAuthenticated("pt")).rejects.toThrow(
      "NEXT_REDIRECT",
    );

    expect(redirectMock).toHaveBeenCalledWith("/pt/post-login");
  });
});
