import type { OnboardingStep } from "./types";

// Passos do onboarding no URL. O `next` (convites) acompanha o fluxo para não
// se perder quando o utilizador volta atrás.
export function onboardingStepPath(
  step: OnboardingStep,
  nextPath?: string | null,
): string {
  const params = new URLSearchParams();

  if (nextPath) {
    params.set("next", nextPath);
  }

  const query = params.toString();
  return `/onboarding/${step}${query ? `?${query}` : ""}`;
}

export function localizedOnboardingStepPath(
  locale: string,
  step: OnboardingStep,
  nextPath?: string | null,
): string {
  return `/${locale}${onboardingStepPath(step, nextPath)}`;
}
