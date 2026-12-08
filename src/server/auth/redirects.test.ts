import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { redirectMock } = vi.hoisted(() => ({
  redirectMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    redirectMock(path);
    throw new Error("NEXT_REDIRECT");
  },
}));

import { redirectWithoutOrganization } from "./redirects";

describe("redirectWithoutOrganization", () => {
  const originalAdminEmails = process.env.ADMIN_EMAILS;

  beforeEach(() => {
    process.env.ADMIN_EMAILS = "admin@test.local";
    redirectMock.mockClear();
  });

  afterEach(() => {
    if (originalAdminEmails === undefined) {
      delete process.env.ADMIN_EMAILS;
    } else {
      process.env.ADMIN_EMAILS = originalAdminEmails;
    }
  });

  it("envia platform admins para o back office", () => {
    expect(() => redirectWithoutOrganization("pt", "admin@test.local")).toThrow(
      "NEXT_REDIRECT",
    );
    expect(redirectMock).toHaveBeenCalledWith("/pt/admin");
  });

  it("envia os restantes utilizadores para o onboarding", () => {
    expect(() => redirectWithoutOrganization("pt", "user@test.local")).toThrow(
      "NEXT_REDIRECT",
    );
    expect(redirectMock).toHaveBeenCalledWith("/pt/onboarding");
  });
});
