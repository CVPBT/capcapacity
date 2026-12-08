import "server-only";
import { redirect } from "next/navigation";
import { isPlatformAdmin } from "@/server/platform/admin";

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
