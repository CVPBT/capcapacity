import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import ResetPasswordForm from "@/features/auth/components/reset-password-form";

export default async function ResetPasswordPage() {
  const t = await getTranslations("Auth");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("resetTitle")}</h1>
      <Suspense fallback={null}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
