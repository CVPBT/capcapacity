"use client";

import { Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { countryName } from "@/features/company/countries";

export type MarketBlindCompanyProfile = {
  country: string | null;
  certifications: string[];
};

type Props = {
  profile: MarketBlindCompanyProfile;
  className?: string;
};

/**
 * Company information allowed in the market before an accepted introduction:
 * country and certifications only. Name, logo, website, region, city, sector,
 * size and reputation are deliberately absent from the public payload.
 */
export function MarketBlindCompany({ profile, className }: Props) {
  const t = useTranslations("Public");
  const locale = useLocale();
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
          <p className="text-sm font-semibold text-foreground">
            {t("blindCompanyLabel")}
          </p>
          <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-muted-foreground">
            {t("blindCompanyBody")}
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
