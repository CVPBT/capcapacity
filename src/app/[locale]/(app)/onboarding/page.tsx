import SignUpFlow from "@/features/auth/components/sign-up-flow";

export default function OnboardingPage() {
  return (
    <div className="mx-auto w-full max-w-lg">
      <div className="rounded-lg border border-border bg-surface p-6 shadow-sm sm:p-8">
        <SignUpFlow startAt="company" />
      </div>
    </div>
  );
}
