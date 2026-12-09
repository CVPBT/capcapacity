"use client";

import { cn } from "cn";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { countryName } from "@/features/company/countries";
import type { BlindCompanyProfile as BlindCompanyProfileData } from "@/features/deals/types";

type Props = {
  profile: BlindCompanyProfileData;
  className?: string;
};

/**
 * Perfil cego de uma empresa antes da aceitação. Apenas país e
 * certificações: nome, dimensão, localização, contactos e reputação
 * nunca chegam ao cliente antes de ambas as empresas aprovarem o deal.
 *
 * O nome e o estado "identidade protegida" vivem no cartão da contraparte;
 * este bloco só acrescenta os dados objetivos disponíveis.
 */
export function BlindCompanyProfile({ profile, className }: Props) {
  const t = useTranslations("Deals.blindProfile");
  const locale = useLocale();
  const country = profile.country ? countryName(profile.country, locale) : null;
  const hasData = Boolean(country) || profile.certifications.length > 0;

  return (
    <section
      aria-label={t("title")}
      className={cn(
        "rounded-lg border border-dashed border-border-strong bg-surface-subtle p-3",
        className,
      )}
    >
      <p className="label-tech">{t("title")}</p>

      {hasData ? (
        <>
          {country ? (
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
              <div>
                <dt className="text-muted-foreground">{t("country")}</dt>
                <dd className="font-medium text-foreground">{country}</dd>
              </div>
            </dl>
          ) : null}

          {profile.certifications.length > 0 ? (
            <div className="mt-2.5">
              <p className="text-xs text-muted-foreground">
                {t("certifications")}
              </p>
              <ul className="mt-1 flex flex-wrap gap-1">
                {profile.certifications.map((certification) => (
                  <li key={certification}>
                    <Badge variant="outline">{certification}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : (
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {t("identityHidden")}
        </p>
      )}
    </section>
  );
}
