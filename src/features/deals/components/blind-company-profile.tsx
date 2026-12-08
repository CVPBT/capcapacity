"use client";

import { cn } from "cn";
import { Lock } from "lucide-react";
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
 * certificações: nome, setor, dimensão, localização, contactos e reputação
 * nunca chegam ao cliente antes de ambas as empresas aprovarem o deal.
 */
export function BlindCompanyProfile({ profile, className }: Props) {
  const t = useTranslations("Deals.blindProfile");
  const tPublic = useTranslations("Public");
  const locale = useLocale();
  const country = profile.country ? countryName(profile.country, locale) : null;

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
          <h3 className="mt-1 text-sm leading-snug font-semibold">
            {tPublic("blindCompanyLabel")}
          </h3>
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
