import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { authenticatedDestination } from "@/server/auth/redirects";
import { requireSession } from "@/server/auth/session";

type Props = {
  params: Promise<{ locale: string }>;
};

// Página de destino após o login: decide entre empresa, admin e onboarding.
export const instant = false;

export default async function PostLoginPage({ params }: Props) {
  const { locale } = await params;
  const session = await requireSession(locale, "/post-login");

  // Utilizadores com organização mas sem organização ativa também vão para a
  // empresa, onde escolhem/ativam a organização.
  const organizations = await auth.api.listOrganizations({
    headers: await headers(),
  });

  redirect(
    authenticatedDestination({
      locale,
      email: session.user.email,
      activeOrganizationId: session.session.activeOrganizationId,
      hasOrganizations: Boolean(organizations && organizations.length > 0),
    }),
  );
}
