import { getTranslations } from "next-intl/server";
import SignInForm from "@/features/auth/components/sign-in-form";

type Props = {
  searchParams: Promise<{ verified?: string | string[] }>;
};

export default async function SignInPage({ searchParams }: Props) {
  const t = await getTranslations("Auth");
  const { verified } = await searchParams;
  const emailVerified = verified === "1";

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("signInTitle")}</h1>
      <SignInForm emailVerified={emailVerified} />
    </div>
  );
}
