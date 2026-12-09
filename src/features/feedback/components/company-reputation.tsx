"use client";

import { Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

export type ReputationDimensions = {
  communication: number | null;
  quality: number | null;
  timeliness: number | null;
};

export type ReputationPanelData = {
  average: number | null;
  count: number;
  published: boolean;
  dimensions?: ReputationDimensions;
};

type Props = {
  reputation: ReputationPanelData;
  className?: string;
};

/**
 * Painel público de reputação. Abaixo do limite de publicações nunca mostra
 * médias nem dimensões: apenas a contagem e a explicação da regra. Os
 * comentários e as avaliações individuais nunca chegam ao cliente.
 */
export function CompanyReputationPanel({ reputation, className }: Props) {
  const t = useTranslations("Feedback");
  const locale = useLocale();
  const published =
    reputation.published && reputation.average !== null && reputation.count > 0;
  const average = published
    ? new Intl.NumberFormat(locale === "pt" ? "pt-PT" : "en-GB", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(reputation.average ?? 0)
    : null;
  const dimensions = [
    {
      key: "communication" as const,
      label: t("company.dimensions.communication"),
      value: reputation.dimensions?.communication ?? null,
    },
    {
      key: "quality" as const,
      label: t("company.dimensions.quality"),
      value: reputation.dimensions?.quality ?? null,
    },
    {
      key: "timeliness" as const,
      label: t("company.dimensions.timeliness"),
      value: reputation.dimensions?.timeliness ?? null,
    },
  ].filter((dimension) => dimension.value !== null);

  return (
    <section
      aria-label={t("company.title")}
      className={[
        "rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6",
        className ?? "",
      ].join(" ")}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-h3">{t("company.title")}</h2>
        </div>
        <Badge variant="neutral">
          {t("company.count", { count: reputation.count })}
        </Badge>
      </div>

      {published ? (
        <>
          <div className="mt-5 flex flex-wrap items-end gap-x-4 gap-y-2">
            <span className="font-heading text-4xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
              {average}
            </span>
            <span className="pb-0.5 text-sm text-muted-foreground">
              {t("company.outOfFive")}
            </span>
            <span className="pb-1">
              <Stars average={reputation.average ?? 0} />
            </span>
          </div>

          {dimensions.length > 0 ? (
            <>
              <p className="mt-5 border-t border-border pt-4 text-xs font-medium tracking-[0.04em] text-muted-foreground uppercase">
                {t("company.dimensionsTitle")}
              </p>
              <dl className="mt-2 grid gap-3 sm:grid-cols-3">
                {dimensions.map((dimension) => {
                  const value = dimension.value ?? 0;
                  const formatted = new Intl.NumberFormat(
                    locale === "pt" ? "pt-PT" : "en-GB",
                    {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    },
                  ).format(value);
                  const width = `${Math.min(100, Math.max(0, (value / 5) * 100))}%`;

                  return (
                    <div key={dimension.key} className="min-w-0">
                      <dt className="text-xs font-medium tracking-[0.04em] text-muted-foreground uppercase">
                        {dimension.label}
                      </dt>
                      <dd className="mt-1 flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground tabular-nums">
                          {formatted}
                        </span>
                        <span
                          role="progressbar"
                          aria-label={dimension.label}
                          aria-valuemin={0}
                          aria-valuemax={5}
                          aria-valuenow={value}
                          aria-valuetext={formatted}
                          className="h-1 flex-1 overflow-hidden rounded-sm bg-border"
                        >
                          <span
                            className="block h-full bg-primary"
                            style={{ width }}
                          />
                        </span>
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </>
          ) : null}
        </>
      ) : (
        <div className="mt-4 rounded-lg border border-dashed border-border-strong bg-surface-subtle p-3.5">
          <p className="text-sm font-medium text-foreground">
            {t("company.notEnoughTitle")}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t("company.notEnoughBody")}
          </p>
        </div>
      )}
    </section>
  );
}

function Stars({ average }: { average: number }) {
  const filled = Math.round(average);

  return (
    <span aria-hidden="true" className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={[
            "size-3.5 shrink-0",
            star <= filled
              ? "fill-warning text-warning"
              : "fill-transparent text-border",
          ].join(" ")}
        />
      ))}
    </span>
  );
}
