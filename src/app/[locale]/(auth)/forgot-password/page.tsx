import { getTranslations } from "next-intl/server";
import AuthPageHeader from "@/features/auth/components/auth-page-header";
import ForgotPasswordForm from "@/features/auth/components/forgot-password-form";
import { redirectIfAuthenticated } from "@/server/auth/redirect-if-authenticated";

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function ForgotPasswordPage({ params }: Props) {
  const { locale } = await params;
  await redirectIfAuthenticated(locale);

  const t = await getTranslations("Auth");

  return (
    <div className="flex flex-col gap-6">
      <AuthPageHeader title={t("forgotTitle")} />
      <ForgotPasswordForm />
    </div>
  );
}
