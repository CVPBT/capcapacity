import { getTranslations } from "next-intl/server";
import AuthPageHeader from "@/features/auth/components/auth-page-header";
import SignInForm from "@/features/auth/components/sign-in-form";
import { redirectIfAuthenticated } from "@/server/auth/redirect-if-authenticated";

// A página lê `searchParams` (verified/next); o login não precisa de ser
// pré-renderizado estaticamente.
export const instant = false;

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    verified?: string | string[];
    next?: string | string[];
  }>;
};

export default async function SignInPage({ params, searchParams }: Props) {
  const [{ locale }, { verified, next }] = await Promise.all([
    params,
    searchParams,
  ]);
  const nextPath = Array.isArray(next) ? next[0] : next;

  await redirectIfAuthenticated(locale, nextPath);

  const t = await getTranslations("Auth");
  const emailVerified = verified === "1";

  return (
    <div className="flex flex-col gap-6">
      <AuthPageHeader title={t("signInTitle")} />
      <SignInForm emailVerified={emailVerified} next={nextPath} />
    </div>
  );
}
