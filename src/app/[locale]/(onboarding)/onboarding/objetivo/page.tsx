import { redirect } from "next/navigation";
import OnboardingFlow from "@/features/onboarding/components/onboarding-flow";
import { getOnboardingContext } from "@/features/onboarding/context";
import { localizedOnboardingStepPath } from "@/features/onboarding/paths";

export const instant = false;

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function OnboardingGoalPage({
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

  return (
    <OnboardingFlow
      step="objetivo"
      user={user}
      company={company}
      nextPath={nextPath}
    />
  );
}
