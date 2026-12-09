"use client";

import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Radar,
  Sparkles,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, buttonVariants } from "@/components/ui/button";
import AuthPageHeader from "@/features/auth/components/auth-page-header";
import { Link } from "@/i18n/navigation";
import type { OnboardingCompany } from "../../types";

type Props = {
  company: OnboardingCompany;
  onBack: () => void;
};

export default function GoalStep({ company, onBack }: Props) {
  const t = useTranslations("SignUp");

  return (
    <div className="flex flex-col gap-5">
      <AuthPageHeader title={t("goalTitle")} description={t("goalSubtitle")} />

      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Building2 aria-hidden="true" className="size-4 text-primary" />
        {t("goalCompanyReady", { name: company.name })}
      </p>

      <div className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
        <GoalCard
          index={1}
          href="/company/offers/new"
          icon={Sparkles}
          title={t("goalOfferTitle")}
          body={t("goalOfferBody")}
        />
        <GoalCard
          index={2}
          href="/company/needs/new"
          icon={Radar}
          title={t("goalNeedTitle")}
          body={t("goalNeedBody")}
        />
        <GoalCard
          index={3}
          href="/company"
          icon={Building2}
          title={t("goalCompanyTitle")}
          body={t("goalCompanyBody")}
        />
      </div>

      <p className="text-xs text-muted-foreground">{t("goalNote")}</p>

      <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
        <Button type="button" variant="outline" size="lg" onClick={onBack}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t("goalBack")}
        </Button>

        <Link
          href="/company"
          className={buttonVariants({ variant: "link", size: "sm" })}
        >
          {t("goalSkip")}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </div>
  );
}

function GoalCard({
  index,
  href,
  icon: Icon,
  title,
  body,
}: {
  index: number;
  href: string;
  icon: typeof Sparkles;
  title: string;
  body: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-4 px-4 py-4 transition-colors hover:bg-surface-subtle"
    >
      <span
        aria-hidden="true"
        className="font-heading text-sm font-semibold text-muted-foreground tabular-nums transition-colors group-hover:text-primary"
      >
        {String(index).padStart(2, "0")}
      </span>
      <span className="grid size-9 shrink-0 place-items-center rounded-md border border-border bg-background text-primary transition-colors group-hover:border-primary/30">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground">
          {title}
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
          {body}
        </span>
      </span>
      <ArrowRight
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
      />
    </Link>
  );
}
