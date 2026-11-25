import { getTranslations } from "next-intl/server";
import AuthPageHeader from "@/features/auth/components/auth-page-header";
import ForgotPasswordForm from "@/features/auth/components/forgot-password-form";

export default async function ForgotPasswordPage() {
  const t = await getTranslations("Auth");

  return (
    <div className="flex flex-col gap-6">
      <AuthPageHeader title={t("forgotTitle")} />
      <ForgotPasswordForm />
    </div>
  );
}
