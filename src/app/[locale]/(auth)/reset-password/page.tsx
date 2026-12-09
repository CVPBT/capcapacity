import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import AuthPageHeader from "@/features/auth/components/auth-page-header";
import ResetPasswordForm from "@/features/auth/components/reset-password-form";
import { redirectIfAuthenticated } from "@/server/auth/redirect-if-authenticated";

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function ResetPasswordPage({ params }: Props) {
  const { locale } = await params;
  await redirectIfAuthenticated(locale);

  const t = await getTranslations("Auth");

  return (
    <div className="flex flex-col gap-6">
      <AuthPageHeader title={t("resetTitle")} />
      <Suspense fallback={null}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
