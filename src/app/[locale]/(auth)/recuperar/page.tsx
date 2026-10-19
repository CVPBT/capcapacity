import { getTranslations } from "next-intl/server";
import ForgotPasswordForm from "@/features/auth/components/forgot-password-form";

export default async function ForgotPasswordPage() {
  const t = await getTranslations("Auth");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("forgotTitle")}</h1>
      <ForgotPasswordForm />
    </div>
  );
}
