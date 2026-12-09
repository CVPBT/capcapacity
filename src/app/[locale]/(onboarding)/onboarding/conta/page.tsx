import OnboardingFlow from "@/features/onboarding/components/onboarding-flow";
import { getOnboardingContext } from "@/features/onboarding/context";

export const instant = false;

type Props = {
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function OnboardingAccountPage({ searchParams }: Props) {
  const { next } = await searchParams;
  const { user, company, nextPath } = await getOnboardingContext(next);

  return (
    <OnboardingFlow
      step="conta"
      user={user}
      company={company}
      nextPath={nextPath}
    />
  );
}
