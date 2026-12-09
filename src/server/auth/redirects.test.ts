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

import {
  authenticatedDestination,
  redirectWithoutOrganization,
} from "./redirects";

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

describe("authenticatedDestination", () => {
  const originalAdminEmails = process.env.ADMIN_EMAILS;

  beforeEach(() => {
    process.env.ADMIN_EMAILS = "admin@test.local";
  });

  afterEach(() => {
    if (originalAdminEmails === undefined) {
      delete process.env.ADMIN_EMAILS;
    } else {
      process.env.ADMIN_EMAILS = originalAdminEmails;
    }
  });

  it("prioriza o back office para um platform admin com empresa", () => {
    expect(
      authenticatedDestination({
        locale: "pt",
        email: "admin@test.local",
        activeOrganizationId: "org-1",
        hasOrganizations: true,
      }),
    ).toBe("/pt/admin");
  });

  it("envia um platform admin sem empresa para o back office", () => {
    expect(
      authenticatedDestination({
        locale: "pt",
        email: "admin@test.local",
        activeOrganizationId: null,
        hasOrganizations: false,
      }),
    ).toBe("/pt/admin");
  });

  it("envia um utilizador com organização ativa para a empresa", () => {
    expect(
      authenticatedDestination({
        locale: "pt",
        email: "user@test.local",
        activeOrganizationId: "org-1",
        hasOrganizations: true,
      }),
    ).toBe("/pt/company");
  });

  it("envia um utilizador com organizações sem ativa para a empresa", () => {
    expect(
      authenticatedDestination({
        locale: "pt",
        email: "user@test.local",
        activeOrganizationId: null,
        hasOrganizations: true,
      }),
    ).toBe("/pt/company");
  });

  it("envia um utilizador sem organização para o onboarding", () => {
    expect(
      authenticatedDestination({
        locale: "pt",
        email: "user@test.local",
        activeOrganizationId: null,
        hasOrganizations: false,
      }),
    ).toBe("/pt/onboarding");
  });
});
