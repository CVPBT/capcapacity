import SignUpFlow from "@/features/auth/components/sign-up-flow";
import { redirectIfAuthenticated } from "@/server/auth/redirect-if-authenticated";

// O registo pode receber `next` (ex.: aceitar um convite depois de criar
// conta); não é uma página estática.
export const instant = false;

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function SignUpPage({ params, searchParams }: Props) {
  const [{ locale }, { next }] = await Promise.all([params, searchParams]);
  const nextPath = Array.isArray(next) ? next[0] : next;

  await redirectIfAuthenticated(locale, nextPath);

  return <SignUpFlow next={nextPath} />;
}
