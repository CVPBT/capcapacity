"use client";

import { ArrowRight, MapPin, ShieldCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { countryName } from "@/features/company/countries";
import { regionName } from "@/features/company/regions";
import { CertificationBadge } from "@/features/listings/components/certification-badge";
import {
  ListingReputation,
  type ListingReputationData,
} from "@/features/listings/components/listing-reputation";
import type { MarketBlindCompanyProfile } from "@/features/listings/components/market-blind-company";
import { monogram } from "@/features/listings/format";
import { Link } from "@/i18n/navigation";

type MarketOrganization =
  | {
      id: string;
      identified: true;
      name: string;
      slug: string;
      profile: { city: string | null; region: string | null } | null;
      reputation: ListingReputationData;
    }
  | {
      id: string;
      identified: false;
      blindProfile: MarketBlindCompanyProfile;
      reputation: ListingReputationData;
    };

type ListingRowItem = {
  id: string;
  title: string;
  category: { name: string };
  organization: MarketOrganization;
};

type AttributeChip = {
  key: string;
  label: string;
  value: string;
};

export type MarketListingRowProps = {
  item: ListingRowItem;
  href: string;
  actionLabel: string;
  chips: AttributeChip[];
  certifications?: string[];
  score?: number | null;
  verified?: boolean;
  distance?: number | null;
};

export function MarketListingRow({
  item,
  href,
  actionLabel,
  chips,
  certifications = [],
  score = null,
  verified = false,
  distance = null,
}: MarketListingRowProps) {
  const t = useTranslations("Public");
  const locale = useLocale();
  const org = item.organization;
  const region =
    org.identified && org.profile?.region
      ? regionName(org.profile.region, locale)
      : null;
  const cityRegion =
    org.identified && org.profile
      ? [org.profile.city, region].filter(Boolean).join(" · ")
      : "";
  const country =
    !org.identified && org.blindProfile.country
      ? countryName(org.blindProfile.country, locale)
      : null;
  const hasBlindMeta = Boolean(country);

  return (
    <li className="group relative overflow-hidden rounded-xl border border-border bg-surface shadow-xs transition-[border-color,box-shadow] hover:border-primary/35 hover:shadow-md">
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-[3px] bg-primary opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
      />

      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
              <span aria-hidden="true" className="h-px w-4 bg-primary/60" />
              {item.category.name}
            </span>
            <ListingReputation reputation={org.reputation} />
            {score !== null ? (
              <Badge variant="accent">{t("matchScore", { score })}</Badge>
            ) : null}
            {verified ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                <ShieldCheck aria-hidden="true" className="size-3.5" />
                {t("verified")}
              </span>
            ) : null}
          </div>

          {certifications.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {certifications.map((certification) => (
                <CertificationBadge key={certification}>
                  {certification}
                </CertificationBadge>
              ))}
            </div>
          ) : null}
        </div>

        <h2 className="text-[1.375rem] leading-snug font-semibold tracking-[-0.01em] text-balance">
          <Link
            href={href}
            className="underline-offset-4 transition-colors hover:text-primary hover:underline"
          >
            {item.title}
          </Link>
        </h2>

        {chips.length > 0 ? (
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {chips.map((chip) => (
              <div
                key={chip.key}
                className="min-w-0 rounded-lg border border-border bg-background/60 px-3 py-2.5"
              >
                <dt className="text-[0.6875rem] leading-snug font-medium tracking-[0.05em] text-muted-foreground uppercase">
                  {chip.label}
                </dt>
                <dd className="mt-1 text-sm leading-snug font-semibold break-words text-foreground tabular-nums">
                  {chip.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}

        <div
          className={[
            "mt-1 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center",
            org.identified || hasBlindMeta
              ? "sm:justify-between"
              : "sm:justify-end",
          ].join(" ")}
        >
          {org.identified ? (
            <Link
              href={`/companies/${org.slug}`}
              className="flex min-w-0 items-center gap-2.5 hover:text-primary"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary text-[0.6875rem] font-semibold text-primary-foreground">
                {monogram(org.name)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">
                  {org.name}
                </span>
                {cityRegion ? (
                  <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin aria-hidden="true" className="size-3 shrink-0" />
                    <span className="truncate">
                      {cityRegion}
                      {distance !== null
                        ? ` · ${t("distance", { km: distance })}`
                        : null}
                    </span>
                  </span>
                ) : null}
              </span>
            </Link>
          ) : hasBlindMeta ? (
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span
                aria-hidden="true"
                className="grid size-8 shrink-0 place-items-center rounded-md border border-border bg-surface-subtle text-muted-foreground"
              >
                <MapPin className="size-3.5" />
              </span>
              {country ? (
                <span className="text-sm font-medium text-foreground">
                  {country}
                </span>
              ) : null}
            </div>
          ) : null}

          <Link
            href={href}
            aria-label={`${actionLabel}: ${item.title}`}
            className="group/cta inline-flex h-9 w-full items-center justify-between gap-6 rounded-md border border-border-strong bg-surface px-3.5 text-sm font-medium text-foreground transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground sm:w-auto sm:justify-center sm:gap-3"
          >
            {actionLabel}
            <ArrowRight
              aria-hidden="true"
              className="size-4 transition-transform group-hover/cta:translate-x-0.5"
            />
          </Link>
        </div>
      </div>
    </li>
  );
}
