import { redirect } from "next/navigation";
import { redirectIfAuthenticated } from "@/server/auth/redirect-if-authenticated";

// O registo passou a ser o primeiro passo do onboarding canónico. Quem já
// tem sessão segue para `/post-login` (ou para `next`, nos convites).
export const instant = false;

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function SignUpPage({ params, searchParams }: Props) {
  const [{ locale }, { next }] = await Promise.all([params, searchParams]);
  const nextPath = Array.isArray(next) ? next[0] : next;

  await redirectIfAuthenticated(locale, nextPath);

  const query = nextPath ? `?next=${encodeURIComponent(nextPath)}` : "";
  redirect(`/${locale}/onboarding/conta${query}`);
}
