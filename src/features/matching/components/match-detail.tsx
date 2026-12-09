"use client";

import { cn } from "cn";
import { CircleAlert, MapPin } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { countryName } from "@/features/company/countries";
import { RequestIntroductionCta } from "@/features/deals/components/request-introduction-cta";
import { CompanyReputationPanel } from "@/features/feedback/components/company-reputation";
import { CertificationBadge } from "@/features/listings/components/certification-badge";
import { ListingReputation } from "@/features/listings/components/listing-reputation";
import { formatAttributeValue } from "@/features/listings/format";
import { factorPriority, LOW_COVERAGE_THRESHOLD, percent } from "../format";
import type { MatchFactor, MatchItem } from "../types";
import {
  FactorStatusIcon,
  factorStatusBar,
  factorStatusLine,
  factorStatusTone,
  statusVariant,
} from "./factor-status";
import { IntroductionStatusBanner } from "./introduction-status";

const SCORE_SEGMENTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const FACTOR_STATUS_ORDER = [
  "match",
  "partial",
  "mismatch",
  "unknown",
] as const;

export default function MatchDetail({ match }: { match: MatchItem }) {
  const t = useTranslations("Discover");
  const tDetail = useTranslations("Discover.detail");
  const locale = useLocale();
  const country = match.counterpart.organization.country
    ? countryName(match.counterpart.organization.country, locale)
    : null;
  const certifications = match.counterpart.organization.certifications;
  const score = match.compatibilityScore;
  const coverage = match.coverageScore;
  const lowCoverage = coverage < LOW_COVERAGE_THRESHOLD;
  const filledSegments = Math.round(score * 10);
  const factors = [...match.explanation.factors].sort(
    (first, second) => factorPriority(first) - factorPriority(second),
  );
  const hasRequiredFactors = factors.some((factor) => factor.required);
  const counterpartMeta = [match.counterpart.category.name, country]
    .filter(Boolean)
    .join(" · ");
  const factorCounts = factors.reduce(
    (counts, factor) => {
      counts[factor.status] += 1;
      return counts;
    },
    { match: 0, partial: 0, mismatch: 0, unknown: 0 },
  );
  const factorSummary = FACTOR_STATUS_ORDER.filter(
    (status) => factorCounts[status] > 0,
  ).map((status) => ({ status, count: factorCounts[status] }));

  function formatFactor(value: unknown, factor: MatchFactor) {
    return formatAttributeValue({
      dataType: factor.dataType,
      unit: factor.unit,
      value,
      locale,
      yes: t("yes"),
      no: t("no"),
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {match.introduction ? (
        <div className="overflow-hidden rounded-lg border border-border">
          <IntroductionStatusBanner introduction={match.introduction} />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <RequestIntroductionCta
            ownListing={{
              kind: match.ownKind,
              id: match.own.id,
              title: match.own.title,
              active: true,
            }}
            target={{
              listing: {
                kind: match.counterpart.kind,
                id: match.counterpart.id,
                title: match.counterpart.title,
                active: true,
              },
              organization: {
                id: match.counterpart.organization.id,
                name: "",
                slug: "",
                city: null,
                region: null,
              },
            }}
            triggerLabel={tDetail("requestContact")}
          />
        </div>
      )}

      <section
        aria-label={tDetail("summaryTitle")}
        className="overflow-hidden rounded-lg border border-border bg-surface shadow-xs"
      >
        <div className="grid divide-y divide-border sm:grid-cols-[minmax(0,1fr)_11rem_minmax(0,1fr)] sm:divide-x sm:divide-y-0">
          <div className="flex flex-col gap-1 p-5 sm:p-6">
            <p className="label-tech">
              {match.ownKind === "offer" ? t("ownOffer") : t("ownNeed")}
            </p>
            <p className="font-medium text-foreground">{match.own.title}</p>
            <p className="text-xs text-muted-foreground">
              {match.own.category.name}
            </p>
          </div>

          <div className="flex flex-col items-center justify-center gap-1.5 p-5 text-center sm:p-4">
            <span className="font-heading text-4xl leading-none font-semibold tracking-tight tabular-nums">
              {percent(score)}
            </span>
            <span className="text-xs text-muted-foreground">
              {t("compatibility")}
            </span>

            <div
              role="progressbar"
              aria-label={t("compatibility")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(score * 100)}
              aria-valuetext={percent(score)}
              className="mt-1 flex w-full max-w-32 gap-1"
            >
              {SCORE_SEGMENTS.map((segment) => (
                <span
                  key={segment}
                  className={cn(
                    "h-1.5 flex-1 rounded-xs",
                    segment < filledSegments ? "bg-primary" : "bg-border",
                  )}
                />
              ))}
            </div>

            <p className="mt-1 text-xs text-muted-foreground">
              {t("coverage")}{" "}
              <span className="font-medium text-foreground tabular-nums">
                {percent(coverage)}
              </span>
            </p>
          </div>

          <div className="flex flex-col gap-1 p-5 sm:p-6">
            <p className="label-tech">
              {match.counterpart.kind === "offer"
                ? t("counterpartOffer")
                : t("counterpartNeed")}
            </p>
            <p className="font-medium text-foreground">
              {match.counterpart.title}
            </p>
            <p className="text-xs text-muted-foreground">{counterpartMeta}</p>
            <div className="mt-1">
              <ListingReputation
                reputation={match.counterpart.organization.reputation}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-3 text-xs text-muted-foreground sm:px-6">
          <span>{tDetail("coverageHint")}</span>
          {lowCoverage ? (
            <span className="inline-flex items-center gap-1 text-warning">
              <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />
              {t("lowCoverage")}. {t("lowCoverageHint")}
            </span>
          ) : null}
        </div>
      </section>

      <CompanyReputationPanel
        reputation={match.counterpart.organization.reputation}
      />

      <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-xs">
        <div className="flex flex-col gap-2 p-5 sm:p-6">
          <h2 className="label-tech font-sans">
            {tDetail("descriptionTitle")}
          </h2>
          <p className="max-w-[70ch] text-base leading-relaxed whitespace-pre-line text-foreground">
            {match.counterpart.description ?? tDetail("noDescription")}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-border bg-surface-subtle/60 px-5 py-4 sm:px-6">
          <p className="inline-flex items-center gap-2 text-base font-medium text-foreground">
            <MapPin
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            {counterpartMeta}
          </p>

          {certifications.length > 0 ? (
            <ul
              aria-label={tDetail("certifications")}
              className="flex flex-wrap items-center gap-1.5"
            >
              {certifications.map((certification) => (
                <li key={certification}>
                  <CertificationBadge>{certification}</CertificationBadge>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-h3">{tDetail("whyTitle")}</h2>
          <p className="max-w-[70ch] text-sm text-muted-foreground">
            {tDetail("whyBody")}
          </p>
        </div>

        {factors.length > 0 ? (
          <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-xs">
            <div className="flex flex-col gap-3 border-b border-border p-5">
              <h3 className="label-tech font-sans">
                {tDetail("factorSummaryTitle")}
              </h3>

              <div
                className="flex h-2 overflow-hidden rounded-full bg-border"
                aria-hidden="true"
              >
                {factorSummary.map(({ status, count }) => (
                  <span
                    key={status}
                    className={cn("h-full", factorStatusBar(status))}
                    style={{ width: `${(count / factors.length) * 100}%` }}
                  />
                ))}
              </div>

              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {factorSummary.map(({ status, count }) => (
                  <li key={status} className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        factorStatusBar(status),
                      )}
                    />
                    {tDetail(`factorSummary.${status}`, { count })}
                  </li>
                ))}
              </ul>
            </div>

            <ul className="divide-y divide-border">
              {factors.map((factor) => (
                <li key={factor.key} className="flex flex-col gap-3 px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 text-sm font-medium break-words">
                      {factor.label}
                      {factor.required ? (
                        <span aria-hidden="true" className="text-danger">
                          {" "}
                          *
                        </span>
                      ) : null}
                    </span>
                    <Badge variant={statusVariant(factor.status)}>
                      {t(`factorStatus.${factor.status}`)}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-3">
                    <div className="flex min-w-0 flex-col items-end text-right">
                      <span className="text-[0.6875rem] text-muted-foreground">
                        {t("offered")}
                      </span>
                      <span className="min-w-0 text-sm font-medium break-words text-foreground">
                        {formatFactor(factor.offerValue, factor)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1" aria-hidden="true">
                      <span
                        className={cn(
                          "h-px w-3 sm:w-5",
                          factorStatusLine(factor.status),
                        )}
                      />
                      <span
                        className={cn(
                          "grid size-7 shrink-0 place-items-center rounded-full",
                          factorStatusTone(factor.status),
                        )}
                      >
                        <FactorStatusIcon status={factor.status} />
                      </span>
                      <span
                        className={cn(
                          "h-px w-3 sm:w-5",
                          factorStatusLine(factor.status),
                        )}
                      />
                    </div>

                    <div className="flex min-w-0 flex-col items-start">
                      <span className="text-[0.6875rem] text-muted-foreground">
                        {t("required")}
                      </span>
                      <span className="min-w-0 text-sm font-medium break-words text-foreground">
                        {formatFactor(factor.needValue, factor)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="rounded-md border border-dashed border-border-strong bg-surface p-4 text-sm text-muted-foreground">
            {tDetail("noFactors")}
          </p>
        )}

        {hasRequiredFactors ? (
          <p className="text-xs text-muted-foreground">
            * {tDetail("requiredFactor")}
          </p>
        ) : null}
      </section>
    </div>
  );
}
