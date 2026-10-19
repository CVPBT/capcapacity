import { getTranslations } from "next-intl/server";
import CreateCompanyForm from "@/features/onboarding/components/create-company-form";

export default async function OnboardingPage() {
  const t = await getTranslations("Onboarding");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-neutral-600">{t("subtitle")}</p>
      </div>
      <CreateCompanyForm />
    </div>
  );
}
