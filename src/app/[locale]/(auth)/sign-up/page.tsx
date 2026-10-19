import { getTranslations } from "next-intl/server";
import SignUpForm from "@/features/auth/components/sign-up-form";

export default async function SignUpPage() {
  const t = await getTranslations("Auth");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("signUpTitle")}</h1>
      <SignUpForm />
    </div>
  );
}
