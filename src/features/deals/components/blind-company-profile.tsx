"use client";

import { cn } from "cn";
import { Lock, Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { countryName } from "@/features/company/countries";
import { formatDate } from "@/features/deals/format";
import type { BlindCompanyProfile as BlindCompanyProfileData } from "@/features/deals/types";

const SECTOR_KEYS = {
  cnc: "sectorCnc",
  storage: "sectorStorage",
  equipment: "sectorEquipment",
  other: "sectorOther",
} as const;

const SIZE_KEYS = {
  micro: "sizeMicro",
  small: "sizeSmall",
  medium: "sizeMedium",
  large: "sizeLarge",
  enterprise: "sizeEnterprise",
} as const;

const DIMENSION_KEYS = ["communication", "quality", "timeliness"] as const;

export type BlindCompanyLabelKey = "companyLabelCnc" | "companyLabel";

/** Label shown before acceptance; the real name never reaches the client. */
export function blindCompanyLabelKey(
  sector: string | null,
): BlindCompanyLabelKey {
  return sector === "cnc" ? "companyLabelCnc" : "companyLabel";
}

function sectorLabelKey(value: string | null): keyof typeof SECTOR_KEYS | null {
  switch (value) {
    case "cnc":
    case "storage":
    case "equipment":
    case "other":
      return value;
    default:
      return null;
  }
}

function sizeLabelKey(value: string | null): keyof typeof SIZE_KEYS | null {
  switch (value) {
    case "micro":
    case "small":
    case "medium":
    case "large":
    case "enterprise":
      return value;
    default:
      return null;
  }
}

type Props = {
  profile: BlindCompanyProfileData;
  className?: string;
};

/**
 * Compact blind profile for an incoming request. It is deliberately smaller
 * than the company page: sector, size, country, certifications, seniority,
 * accepted contacts and aggregated reputation.
 */
export function BlindCompanyProfile({ profile, className }: Props) {
  const t = useTranslations("Deals.blindProfile");
  const tCompany = useTranslations("Company");
  const tFeedback = useTranslations("Feedback");
  const locale = useLocale();
  const label = t(blindCompanyLabelKey(profile.sector));
  const sectorKey = sectorLabelKey(profile.sector);
  const sizeKey = sizeLabelKey(profile.companySize);
  const country = profile.country ? countryName(profile.country, locale) : null;
  const ratingFormat = new Intl.NumberFormat(
    locale === "pt" ? "pt-PT" : "en-GB",
    {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    },
  );
  const published =
    profile.reputation.published && profile.reputation.averageOverall !== null;
  const dimensions = DIMENSION_KEYS.map((key) => ({
    key,
    value: profile.reputation.dimensions[key],
  })).filter(
    (
      dimension,
    ): dimension is { key: (typeof DIMENSION_KEYS)[number]; value: number } =>
      dimension.value !== null,
  );

  return (
    <section
      aria-label={t("title")}
      className={cn(
        "rounded-lg border border-dashed border-border-strong bg-surface-subtle p-3",
        className,
      )}
    >
      <div className="flex items-start gap-2">
        <span
          aria-hidden="true"
          className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-sm border border-border-strong bg-surface text-muted-foreground"
        >
          <Lock className="size-3" />
        </span>
        <div className="min-w-0">
          <p className="label-tech">{t("title")}</p>
          <h3 className="mt-1 text-sm leading-snug font-semibold">{label}</h3>
          <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-muted-foreground">
            {t("identityHidden")}
          </p>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
        {country ? (
          <div>
            <dt className="text-muted-foreground">{t("country")}</dt>
            <dd className="font-medium text-foreground">{country}</dd>
          </div>
        ) : null}
        {sectorKey ? (
          <div>
            <dt className="text-muted-foreground">{t("sector")}</dt>
            <dd className="font-medium text-foreground">
              {tCompany(SECTOR_KEYS[sectorKey])}
            </dd>
          </div>
        ) : null}
        {sizeKey ? (
          <div>
            <dt className="text-muted-foreground">{t("size")}</dt>
            <dd className="font-medium text-foreground">
              {tCompany(SIZE_KEYS[sizeKey])}
            </dd>
          </div>
        ) : null}
      </dl>

      {profile.certifications.length > 0 ? (
        <div className="mt-2.5">
          <p className="text-xs text-muted-foreground">{t("certifications")}</p>
          <ul className="mt-1 flex flex-wrap gap-1">
            {profile.certifications.map((certification) => (
              <li key={certification}>
                <Badge variant="outline">{certification}</Badge>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="mt-2.5 text-[0.6875rem] text-muted-foreground">
        {t("memberSince", {
          date: formatDate(profile.memberSince, locale),
        })}
      </p>

      {profile.acceptedContactsCount > 2 ? (
        <p className="mt-1 text-[0.6875rem] text-muted-foreground">
          {t("acceptedContacts", { count: profile.acceptedContactsCount })}
        </p>
      ) : null}

      <div className="mt-3 border-t border-border pt-2.5">
        <p className="label-tech">{t("reputation")}</p>
        {published ? (
          <div className="mt-1.5 flex flex-col gap-1.5">
            <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm font-semibold tabular-nums">
              <Star
                aria-hidden="true"
                className="size-3.5 shrink-0 translate-y-0.5 fill-warning text-warning"
              />
              {ratingFormat.format(profile.reputation.averageOverall ?? 0)}
              <span className="text-xs font-normal text-muted-foreground">
                {tFeedback("company.outOfFive")}
              </span>
              <span aria-hidden="true" className="text-muted-foreground/60">
                ·
              </span>
              <span className="text-xs font-normal text-muted-foreground">
                {tFeedback("company.count", {
                  count: profile.reputation.count,
                })}
              </span>
            </p>

            {dimensions.length > 0 ? (
              <dl className="flex flex-col gap-1 text-xs">
                {dimensions.map((dimension) => (
                  <div
                    key={dimension.key}
                    className="flex items-center justify-between gap-3"
                  >
                    <dt className="text-muted-foreground">
                      {tFeedback(`company.dimensions.${dimension.key}`)}
                    </dt>
                    <dd className="font-medium tabular-nums">
                      {ratingFormat.format(dimension.value)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">
            {tFeedback("company.notEnoughTitle")}
          </p>
        )}
      </div>
    </section>
  );
}
