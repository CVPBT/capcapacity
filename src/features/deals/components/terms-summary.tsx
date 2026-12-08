"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { FullTermsLink } from "@/features/deals/components/full-terms-link";
import { formatMoney, formatPercent } from "@/features/deals/format";
import type { DealTerms } from "@/features/deals/types";

type Props = {
  terms: DealTerms;
  className?: string;
};

/**
 * Resumo dos termos da plataforma usado antes de pedir/aceitar uma
 * introdução ou os termos de um negócio. A versão vem sempre do servidor.
 */
function TermsSummary({ terms, className }: Props) {
  const t = useTranslations("Deals.terms");
  const locale = useLocale();
  const titleId = useId();
  const { policy } = terms;

  return (
    <section
      aria-labelledby={titleId}
      className={
        className ?? "flex flex-col gap-3 rounded-lg border border-border p-4"
      }
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={titleId} className="text-sm font-semibold">
          {t("title")}
        </h3>
        <p className="text-[0.6875rem] text-muted-foreground">
          {t("version", { version: terms.version })}
        </p>
      </div>

      <ul className="flex flex-col gap-2.5">
        {[
          t("commission", {
            rate: formatPercent(policy.rate, locale),
            minimum: formatMoney(policy.minimum, "EUR", locale),
            maximum: formatMoney(policy.maximum, "EUR", locale),
          }),
          t("nonCircumvention", {
            months: policy.nonCircumventionMonths,
          }),
          t("payment"),
          t("contacts"),
        ].map((term) => (
          <li
            key={term}
            className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground"
          >
            <span
              aria-hidden="true"
              className="mt-2 size-1 shrink-0 rounded-full bg-primary"
            />
            <span>{term}</span>
          </li>
        ))}
      </ul>

      <FullTermsLink />
    </section>
  );
}

export { TermsSummary };
