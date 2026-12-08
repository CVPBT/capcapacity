"use client";

import { cn } from "cn";
import { ArrowUpRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

function FullTermsLink({ className }: { className?: string }) {
  const t = useTranslations("ManagedDealsTerms.page");

  return (
    <Link
      href="/legal/managed-deals"
      target="_blank"
      rel="noreferrer"
      className={cn(
        "inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline",
        className,
      )}
    >
      {t("fullTermsLink")}
      <ArrowUpRight aria-hidden="true" className="size-3.5" />
    </Link>
  );
}

export { FullTermsLink };
