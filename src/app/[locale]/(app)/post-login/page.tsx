import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { redirectWithoutOrganization } from "@/server/auth/redirects";
import { requireSession } from "@/server/auth/session";

type Props = {
  params: Promise<{ locale: string }>;
};

// Página de destino após o login: decide entre empresa, admin e onboarding.
export const instant = false;

export default async function PostLoginPage({ params }: Props) {
  const { locale } = await params;
  const session = await requireSession(locale, "/post-login");

  if (session.session.activeOrganizationId) {
    redirect(`/${locale}/company`);
  }

  // Utilizadores com organização mas sem organização ativa vão para a
  // empresa, onde escolhem/ativam a organização. Só quem não tem nenhuma
  // segue para o admin (platform admin) ou onboarding.
  const organizations = await auth.api.listOrganizations({
    headers: await headers(),
  });

  if (organizations && organizations.length > 0) {
    redirect(`/${locale}/company`);
  }

  redirectWithoutOrganization(locale, session.user.email);
}
