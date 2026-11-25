import SignUpFlow from "@/features/auth/components/sign-up-flow";

export default function OnboardingPage() {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="relative overflow-hidden rounded-lg border border-border bg-surface p-6 shadow-sm sm:p-8">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1 bg-primary"
        />
        <SignUpFlow startAt="company" />
      </div>
    </div>
  );
}
