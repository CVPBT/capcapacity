import { getTranslations } from "next-intl/server";
import AuthPageHeader from "@/features/auth/components/auth-page-header";
import SignInForm from "@/features/auth/components/sign-in-form";

// A página lê `searchParams` (verified/next); o login não precisa de ser
// pré-renderizado estaticamente.
export const instant = false;

type Props = {
  searchParams: Promise<{
    verified?: string | string[];
    next?: string | string[];
  }>;
};

export default async function SignInPage({ searchParams }: Props) {
  const t = await getTranslations("Auth");
  const { verified, next } = await searchParams;
  const emailVerified = verified === "1";
  const nextPath = Array.isArray(next) ? next[0] : next;

  return (
    <div className="flex flex-col gap-6">
      <AuthPageHeader title={t("signInTitle")} />
      <SignInForm emailVerified={emailVerified} next={nextPath} />
    </div>
  );
}
