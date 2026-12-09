"use client";

import { Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

export type ListingReputationData = {
  average: number | null;
  count: number;
  published: boolean;
  /** Opcional: os cartões não usam as dimensões, os painéis usam. */
  dimensions?: {
    communication: number | null;
    quality: number | null;
    timeliness: number | null;
  };
};

type Props = {
  reputation: ListingReputationData;
  className?: string;
};

/**
 * Reputação compacta dos cartões e do cabeçalho da listagem. Abaixo do limite
 * de publicações nunca mostra uma média; apenas um badge discreto de empresa
 * nova, para não sugerir uma classificação que ainda não existe.
 */
export function ListingReputation({ reputation, className }: Props) {
  const t = useTranslations("Feedback");
  const locale = useLocale();

  if (!reputation.published || reputation.average === null) {
    return (
      <span
        className={`inline-flex shrink-0 items-center rounded-full border border-border px-1.5 py-0.5 text-[0.625rem] font-medium tracking-[0.06em] text-muted-foreground uppercase ${className ?? ""}`}
        title={t("company.notEnoughTitle")}
      >
        {t("company.compactNew")}
      </span>
    );
  }

  const average = new Intl.NumberFormat(locale === "pt" ? "pt-PT" : "en-GB", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(reputation.average);
  const label = t("company.compactRating", {
    average,
    count: reputation.count,
  });

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 text-xs font-medium text-foreground tabular-nums ${className ?? ""}`}
      title={label}
    >
      <span className="sr-only">{label}</span>
      <Star
        aria-hidden="true"
        className="size-3.5 shrink-0 fill-warning text-warning"
      />
      <span aria-hidden="true">{average}</span>
      <span aria-hidden="true" className="text-muted-foreground/60">
        ·
      </span>
      <span aria-hidden="true" className="text-muted-foreground">
        {reputation.count}
      </span>
    </span>
  );
}
