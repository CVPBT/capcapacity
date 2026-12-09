"use client";

import { cn } from "cn";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { onboardingStepPath } from "../paths";
import type {
  OnboardingCompany,
  OnboardingStep,
  OnboardingUser,
} from "../types";
import AccountStep from "./steps/account-step";
import CompanyStep from "./steps/company-step";
import GoalStep from "./steps/goal-step";

type Props = {
  step: OnboardingStep;
  user: OnboardingUser | null;
  company: OnboardingCompany | null;
  nextPath: string | null;
};

const STEPS = [
  { id: "conta", labelKey: "stepAccount" },
  { id: "empresa", labelKey: "stepCompany" },
  { id: "objetivo", labelKey: "stepGoal" },
] as const;

export default function OnboardingFlow({
  step,
  user,
  company,
  nextPath,
}: Props) {
  const t = useTranslations("SignUp");
  const router = useRouter();
  const currentIndex = STEPS.findIndex((item) => item.id === step);

  const reachable: Record<OnboardingStep, boolean> = {
    conta: true,
    empresa: Boolean(user),
    objetivo: Boolean(company),
  };

  function goTo(next: OnboardingStep) {
    router.push(onboardingStepPath(next, nextPath));
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <p className="label-tech text-primary">{t("onboardingEyebrow")}</p>

        <ol
          aria-label={t("stepsLabel")}
          className="flex items-stretch gap-2 sm:gap-3"
        >
          {STEPS.map((item, index) => {
            const active = item.id === step;
            const done = index < currentIndex;
            const available = reachable[item.id] && !active;

            const content = (
              <>
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-0.5 w-full rounded-sm",
                    active || done ? "bg-primary" : "bg-border",
                  )}
                />
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded-full border text-[0.625rem] font-semibold tabular-nums",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : done
                          ? "border-success/30 bg-success-subtle text-success"
                          : "border-border bg-surface text-muted-foreground",
                    )}
                  >
                    {done ? (
                      <Check aria-hidden="true" className="size-3" />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span
                    className={cn(
                      "truncate text-xs font-medium",
                      active ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {t(item.labelKey)}
                  </span>
                </span>
              </>
            );

            return (
              <li
                key={item.id}
                aria-current={active ? "step" : undefined}
                className="flex min-w-0 flex-1 flex-col gap-2"
              >
                {available ? (
                  <Link
                    href={onboardingStepPath(item.id, nextPath)}
                    className="flex min-w-0 flex-col gap-2 rounded-sm transition-opacity hover:opacity-80 focus-visible:ring-[3px] focus-visible:ring-ring/35 focus-visible:outline-none"
                  >
                    {content}
                  </Link>
                ) : (
                  <span
                    aria-disabled={!reachable[item.id] ? true : undefined}
                    className="flex min-w-0 flex-col gap-2"
                  >
                    {content}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-border bg-surface p-6 shadow-panel sm:p-8">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1 bg-primary"
        />

        {step === "conta" ? (
          <AccountStep
            user={user}
            company={company}
            nextPath={nextPath}
            onCompany={() => goTo("empresa")}
            onGoal={() => goTo("objetivo")}
          />
        ) : null}

        {step === "empresa" ? (
          <CompanyStep
            company={company}
            userId={user?.id ?? null}
            onBack={() => goTo("conta")}
            onSaved={() => goTo("objetivo")}
          />
        ) : null}

        {step === "objetivo" && company ? (
          <GoalStep company={company} onBack={() => goTo("empresa")} />
        ) : null}
      </div>
    </div>
  );
}
