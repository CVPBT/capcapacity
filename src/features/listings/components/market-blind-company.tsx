"use client";

import { Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { countryName } from "@/features/company/countries";
import { regionName } from "@/features/company/regions";
import {
  ListingReputation,
  type ListingReputationData,
} from "@/features/listings/components/listing-reputation";

export type MarketBlindCompanyProfile = {
  sector: string | null;
  companySize: string | null;
  region: string | null;
  country: string | null;
  certifications: string[];
};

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

function sectorLabelKey(value: string | null): keyof typeof SECTOR_KEYS | null {
  return value && value in SECTOR_KEYS
    ? (value as keyof typeof SECTOR_KEYS)
    : null;
}

function sizeLabelKey(value: string | null): keyof typeof SIZE_KEYS | null {
  return value && value in SIZE_KEYS ? (value as keyof typeof SIZE_KEYS) : null;
}

type Props = {
  profile: MarketBlindCompanyProfile;
  reputation?: ListingReputationData;
  className?: string;
};

/**
 * Company identity withheld from market viewers without an active contract.
 * The listing and its attribute values stay visible; only the company name,
 * logo, slug, exact city and website are hidden.
 */
export function MarketBlindCompany({ profile, reputation, className }: Props) {
  const t = useTranslations("Public");
  const tCompany = useTranslations("Company");
  const locale = useLocale();
  const sectorKey = sectorLabelKey(profile.sector);
  const sizeKey = sizeLabelKey(profile.companySize);
  const region = profile.region ? regionName(profile.region, locale) : null;
  const country = profile.country ? countryName(profile.country, locale) : null;

  return (
    <section
      aria-label={t("blindCompanyLabel")}
      className={[
        "rounded-lg border border-dashed border-border-strong bg-surface-subtle p-3",
        className ?? "",
      ].join(" ")}
    >
      <div className="flex items-start gap-2">
        <span
          aria-hidden="true"
          className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-sm border border-border-strong bg-surface text-muted-foreground"
        >
          <Lock className="size-3" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-sm font-semibold text-foreground">
              {t("blindCompanyLabel")}
            </p>
            {reputation ? <ListingReputation reputation={reputation} /> : null}
          </div>
          <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-muted-foreground">
            {t("blindCompanyBody")}
          </p>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
        {region ? (
          <div>
            <dt className="text-muted-foreground">{t("region")}</dt>
            <dd className="font-medium text-foreground">{region}</dd>
          </div>
        ) : null}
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
    </section>
  );
}
