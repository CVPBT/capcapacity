import "server-only";
import { redirect } from "next/navigation";
import { isPlatformAdmin } from "@/server/platform/admin";

type AuthenticatedDestinationInput = {
  locale: string;
  email: string | null | undefined;
  activeOrganizationId: string | null | undefined;
  hasOrganizations: boolean;
};

/**
 * Destino de um utilizador autenticado.
 *
 * O role de platform admin tem prioridade: mesmo com empresa, pertence ao
 * back office. Os restantes vão para a empresa (com organização ativa ou
 * apenas membros) ou, sem nenhuma, para o onboarding.
 */
export function authenticatedDestination({
  locale,
  email,
  activeOrganizationId,
  hasOrganizations,
}: AuthenticatedDestinationInput): string {
  if (isPlatformAdmin(email)) {
    return `/${locale}/admin`;
  }

  if (activeOrganizationId || hasOrganizations) {
    return `/${locale}/company`;
  }

  return `/${locale}/onboarding`;
}

/**
 * Destino de um utilizador autenticado que ainda não tem organização.
 *
 * Platform admins vão para o back office; os restantes para o onboarding.
 * Assim a conta de administração não fica presa no fluxo de criação de
 * empresa só porque não pertence a nenhuma organização.
 */
export function redirectWithoutOrganization(
  locale: string,
  email: string | null | undefined,
): never {
  redirect(
    isPlatformAdmin(email) ? `/${locale}/admin` : `/${locale}/onboarding`,
  );
}
