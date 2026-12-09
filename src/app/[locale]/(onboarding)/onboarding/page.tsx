import { redirect } from "next/navigation";
import { getOnboardingContext } from "@/features/onboarding/context";
import { localizedOnboardingStepPath } from "@/features/onboarding/paths";

export const instant = false;

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string | string[] }>;
};

// Entrada canónica: manda cada utilizador para o passo certo e evita que
// `/onboarding` fique num estado ambíguo.
export default async function OnboardingEntryPage({
  params,
  searchParams,
}: Props) {
  const [{ locale }, { next }] = await Promise.all([params, searchParams]);
  const { user, company, nextPath } = await getOnboardingContext(next);

  if (!user) {
    redirect(localizedOnboardingStepPath(locale, "conta", nextPath));
  }

  if (!company) {
    redirect(localizedOnboardingStepPath(locale, "empresa", nextPath));
  }

  redirect(`/${locale}/company`);
}
