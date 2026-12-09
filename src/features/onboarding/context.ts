import "server-only";
import { safeNextPath } from "@/lib/safe-next";
import { getSession } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import type { OnboardingCompany, OnboardingUser } from "./types";

function parseMetadata(value: string | null): Record<string, unknown> {
  if (!value) {
    return {};
  }

  try {
    const parsed = JSON.parse(value);

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }

    return {};
  } catch {
    return {};
  }
}

function readText(metadata: Record<string, unknown>, key: string): string {
  const value = metadata[key];

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  return "";
}

export type OnboardingContext = {
  user: OnboardingUser | null;
  company: OnboardingCompany | null;
  nextPath: string | null;
};

/**
 * Estado de entrada do onboarding: sessão, empresa (se já existir) e destino
 * opcional. A empresa é lida da associação do utilizador, não apenas da
 * organização ativa, para o fluxo continuar correto depois de um login.
 */
export async function getOnboardingContext(
  next?: string | string[] | null,
): Promise<OnboardingContext> {
  const nextPath = safeNextPath(next);
  const session = await getSession();

  if (!session?.user) {
    return { user: null, company: null, nextPath };
  }

  const user: OnboardingUser = {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    emailVerified: session.user.emailVerified,
  };

  const memberships = await getPrisma().member.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "asc" },
    select: {
      organization: {
        select: {
          id: true,
          name: true,
          metadata: true,
          profile: {
            select: {
              description: true,
              website: true,
              city: true,
              region: true,
            },
          },
        },
      },
    },
  });

  const membership =
    memberships.find(
      (item) => item.organization.id === session.session.activeOrganizationId,
    ) ?? memberships[0];

  if (!membership?.organization) {
    return { user, company: null, nextPath };
  }

  const organization = membership.organization;
  const metadata = parseMetadata(organization.metadata);

  const company: OnboardingCompany = {
    organizationId: organization.id,
    name: organization.name,
    companySize: readText(metadata, "companySize"),
    city: organization.profile?.city ?? "",
    region: organization.profile?.region ?? "",
    website: organization.profile?.website ?? "",
    description: organization.profile?.description ?? "",
  };

  return { user, company, nextPath };
}
