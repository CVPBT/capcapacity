import { getTranslations } from "next-intl/server";
import SignInForm from "@/features/auth/components/sign-in-form";

export default async function SignInPage() {
  const t = await getTranslations("Auth");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("signInTitle")}</h1>
      <SignInForm />
    </div>
  );
}
