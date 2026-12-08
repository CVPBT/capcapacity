"use client";

import { ArrowLeft, Building2, CalendarDays, MapPin } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { regionName } from "@/features/company/regions";
import { ContractGate } from "@/features/contracts/components/contract-gate";
import { ListingReputation } from "@/features/listings/components/listing-reputation";
import {
  MarketBlindCompany,
  type MarketBlindCompanyProfile,
} from "@/features/listings/components/market-blind-company";
import { asRecord, formatAttributeValue } from "@/features/listings/format";
import { Link } from "@/i18n/navigation";

type AttributeDefinition = {
  key: string;
  name: string;
  dataType: string;
  unit: string | null;
  isRequired: boolean;
};

type MarketOrganization =
  | {
      id: string;
      identified: true;
      name: string;
      slug: string;
      profile: { city: string | null; region: string | null } | null;
    }
  | {
      id: string;
      identified: false;
      blindProfile: MarketBlindCompanyProfile;
    };

/**
 * Public summary of a listing for viewers without an active contract. The
 * listing and its attribute values are public; the company identity is not.
 */
export type PublicListingDetailData = {
  id: string;
  kind: "offer" | "need";
  title: string;
  publishedAt: string | Date | null;
  attributes: unknown;
  category: {
    id: string;
    name: string;
    slug: string;
    attributeDefinitions: AttributeDefinition[];
  };
  organization: MarketOrganization;
  reputation: {
    average: number | null;
    count: number;
    published: boolean;
  };
};

type Props = {
  kind: "offer" | "need";
  listing: PublicListingDetailData;
  locale: string;
};

export default function LockedListingDetail({ kind, listing }: Props) {
  const t = useTranslations("Public");
  const locale = useLocale();
  const definitions = listing.category.attributeDefinitions;
  const company = listing.organization;
  const attributes = asRecord(listing.attributes);
  const region =
    company.identified && company.profile?.region
      ? regionName(company.profile.region, locale)
      : null;
  const cityRegion =
    company.identified && company.profile
      ? [company.profile.city, region].filter(Boolean).join(" · ")
      : "";

  const marketPath =
    kind === "offer" ? "/market?tab=offers" : "/market?tab=needs";
  const detailPath = kind === "offer" ? "/offers" : "/needs";
  const kindLabel = kind === "offer" ? t("offers") : t("needs");
  const published = listing.publishedAt
    ? new Intl.DateTimeFormat(locale === "pt" ? "pt-PT" : "en-GB", {
        dateStyle: "long",
      }).format(new Date(listing.publishedAt))
    : null;

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label={t("breadcrumb")} className="text-sm">
        <Link
          href={marketPath}
          className="inline-flex items-center gap-1.5 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          {kindLabel}
        </Link>
      </nav>

      <div className="mt-2 flex flex-col gap-10">
        <header className="border-b border-border pb-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Badge variant="outline">{listing.category.name}</Badge>
            <Badge variant="accent">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-accent-foreground/70"
              />
              {kind === "offer" ? t("available") : t("lookingFor")}
            </Badge>
            {published ? (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <CalendarDays aria-hidden="true" className="size-3.5" />
                {t("publishedOn", { date: published })}
              </span>
            ) : null}
          </div>

          <h1 className="mt-5 max-w-[24ch] text-h1">{listing.title}</h1>

          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {company.identified ? (
              <span className="inline-flex items-center gap-1.5">
                <Building2 aria-hidden="true" className="size-4" />
                {company.name}
                <ListingReputation reputation={listing.reputation} />
              </span>
            ) : null}
            {company.identified && cityRegion ? (
              <span className="inline-flex items-center gap-1.5">
                <MapPin aria-hidden="true" className="size-4" />
                {cityRegion}
              </span>
            ) : null}
          </div>

          {!company.identified ? (
            <MarketBlindCompany
              profile={company.blindProfile}
              reputation={listing.reputation}
              className="mt-5 max-w-xl"
            />
          ) : null}
        </header>

        <ContractGate returnTo={`${detailPath}/${listing.id}`} />

        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h2 className="text-h3">{t("technicalAttributes")}</h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {t("attributeCount", { count: definitions.length })}
            </span>
          </div>

          <dl className="divide-y divide-border border-y border-border">
            {definitions.map((definition) => (
              <div
                key={definition.key}
                className="grid gap-1 py-3 sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-baseline sm:gap-4"
              >
                <dt className="flex items-center gap-2 text-xs font-medium tracking-[0.04em] text-muted-foreground uppercase">
                  {definition.name}
                  {definition.unit ? (
                    <span className="normal-case">({definition.unit})</span>
                  ) : null}
                </dt>
                <dd className="text-sm font-medium text-foreground tabular-nums">
                  {formatAttributeValue({
                    dataType: definition.dataType,
                    unit: definition.unit,
                    value: attributes[definition.key],
                    locale,
                    yes: t("yes"),
                    no: t("no"),
                  })}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
