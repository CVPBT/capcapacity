"use client";

import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CalendarDays,
  Globe,
  LockKeyhole,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { regionName } from "@/features/company/regions";
import { MarketInterestCta } from "@/features/deals/components/market-interest-cta";
import type { IntroRequestTarget } from "@/features/deals/types";
import { ListingReputation } from "@/features/listings/components/listing-reputation";
import {
  MarketBlindCompany,
  type MarketBlindCompanyProfile,
} from "@/features/listings/components/market-blind-company";
import {
  asRecord,
  distanceFor,
  formatAttributeValue,
  isVerifiedListing,
  monogram,
} from "@/features/listings/format";
import { Link } from "@/i18n/navigation";
import {
  type AvailabilityType,
  formatAvailabilityDate,
} from "@/lib/availability";
import { DEMO_MODE } from "@/lib/demo";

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
      profile: {
        description: string | null;
        website: string | null;
        city: string | null;
        region: string | null;
      } | null;
    }
  | {
      id: string;
      identified: false;
      blindProfile: MarketBlindCompanyProfile;
    };

export type ListingDetailData = {
  id: string;
  title: string;
  description: string | null;
  attributes: unknown;
  availabilityType: AvailabilityType | null;
  availableFrom: string | Date | null;
  availableUntil: string | Date | null;
  leadTimeDays: number | null;
  availabilityNote: string | null;
  createdAt: string | Date;
  category: {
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

export type SimilarListing = {
  id: string;
  title: string;
  category: { name: string };
  organization: { name: string; slug: string };
};

type Props = {
  kind: "offer" | "need";
  listing: ListingDetailData;
  similar: SimilarListing[];
  locale: string;
};

export default function ListingDetail({
  kind,
  listing,
  similar,
  locale,
}: Props) {
  const t = useTranslations("Public");
  const tDeals = useTranslations("Deals.listingContact");
  const availabilityT = useTranslations("Listings");
  const attributes = asRecord(listing.attributes);
  const definitions = listing.category.attributeDefinitions;
  const verified = DEMO_MODE && isVerifiedListing(listing.id);
  const company = listing.organization;
  const identifiedCompany = company.identified ? company : null;
  const profile = identifiedCompany?.profile ?? null;
  const region = identifiedCompany?.profile?.region
    ? regionName(identifiedCompany.profile.region, locale)
    : null;
  const cityRegion = identifiedCompany?.profile
    ? [identifiedCompany.profile.city, region].filter(Boolean).join(" · ")
    : "";

  const marketPath =
    kind === "offer" ? "/market?tab=offers" : "/market?tab=needs";
  const detailPath = kind === "offer" ? "/offers" : "/needs";
  const kindLabel = kind === "offer" ? t("offers") : t("needs");
  const interestTarget: IntroRequestTarget = {
    listing: { kind, id: listing.id, title: listing.title },
    organization: {
      id: company.id,
      name: identifiedCompany?.name ?? "",
      slug: identifiedCompany?.slug ?? "",
      city: identifiedCompany?.profile?.city ?? null,
      region:
        identifiedCompany?.profile?.region ??
        (company.identified ? null : company.blindProfile.region),
    },
  };
  const published = new Intl.DateTimeFormat(
    locale === "pt" ? "pt-PT" : "en-GB",
    { dateStyle: "long" },
  ).format(new Date(listing.createdAt));

  const availabilityLabel = (() => {
    switch (listing.availabilityType) {
      case "IMMEDIATE":
        return availabilityT("availabilityImmediate");
      case "LEAD_TIME":
        return listing.leadTimeDays !== null
          ? availabilityT("availabilityLeadTimeValue", {
              days: listing.leadTimeDays,
            })
          : availabilityT("availabilityLeadTime");
      case "FROM_DATE": {
        const from = formatAvailabilityDate(listing.availableFrom, locale);

        if (!from) return null;

        const until = formatAvailabilityDate(listing.availableUntil, locale);

        return until
          ? availabilityT("availabilityRangeValue", { from, until })
          : availabilityT("availabilityFromValue", { from });
      }
      case "ON_REQUEST":
        return availabilityT("availabilityOnRequest");
      default:
        return null;
    }
  })();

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

      <div className="mt-2 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-12">
        <div className="flex min-w-0 flex-col gap-10">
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
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <CalendarDays aria-hidden="true" className="size-3.5" />
                {t("publishedOn", { date: published })}
              </span>
              {availabilityLabel ? (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <CalendarDays aria-hidden="true" className="size-3.5" />
                  {availabilityLabel}
                </span>
              ) : null}
            </div>

            <h1 className="mt-5 max-w-[24ch] text-h1">{listing.title}</h1>

            {listing.description ? (
              <p className="mt-4 max-w-[68ch] whitespace-pre-line leading-relaxed text-muted-foreground">
                {listing.description}
              </p>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
              {identifiedCompany ? (
                <span className="inline-flex items-center gap-1.5">
                  <Building2 aria-hidden="true" className="size-4" />
                  {identifiedCompany.name}
                </span>
              ) : null}
              {cityRegion ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin aria-hidden="true" className="size-4" />
                  {cityRegion}
                  {DEMO_MODE
                    ? ` · ${t("distance", { km: distanceFor(listing.id) })}`
                    : null}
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

          <div className="lg:hidden">
            <MarketInterestCta target={interestTarget} />
          </div>

          <section className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-h3">{t("technicalAttributes")}</h2>
              <span className="text-xs text-muted-foreground tabular-nums">
                {t("attributeCount", { count: definitions.length })}
              </span>
            </div>

            <dl className="divide-y divide-border border-y border-border">
              {definitions.map((definition) => {
                const value = attributes[definition.key];

                return (
                  <div
                    key={definition.key}
                    className="grid gap-1 py-3 sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-baseline sm:gap-4"
                  >
                    <dt className="flex items-center gap-2 text-xs font-medium tracking-[0.04em] text-muted-foreground uppercase">
                      {definition.name}
                      {definition.isRequired ? (
                        <span aria-hidden="true" className="text-danger">
                          *
                        </span>
                      ) : null}
                    </dt>
                    <dd className="text-sm font-medium text-foreground tabular-nums">
                      {formatAttributeValue({
                        dataType: definition.dataType,
                        unit: definition.unit,
                        value,
                        locale,
                        yes: t("yes"),
                        no: t("no"),
                      })}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="text-h3">{t("aboutCompany")}</h2>

            {!company.identified ? (
              <MarketBlindCompany
                profile={company.blindProfile}
                reputation={listing.reputation}
                className="border-t-0 pt-0"
              />
            ) : (
              <div className="border-t border-border-strong pt-6">
                <div className="flex flex-wrap items-start gap-4">
                  <span className="grid size-14 shrink-0 place-items-center rounded-sm bg-primary text-sm font-semibold text-primary-foreground">
                    {monogram(identifiedCompany?.name ?? "")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-h3">{identifiedCompany?.name}</h3>
                      <ListingReputation reputation={listing.reputation} />
                      {verified ? (
                        <Badge variant="success">
                          <ShieldCheck aria-hidden="true" className="size-3" />
                          {t("verified")}
                        </Badge>
                      ) : null}
                    </div>
                    {cityRegion ? (
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <MapPin aria-hidden="true" className="size-3.5" />
                        {cityRegion}
                      </p>
                    ) : null}
                  </div>
                  {identifiedCompany ? (
                    <Link
                      href={`/companies/${identifiedCompany.slug}`}
                      className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {t("viewCompany")}
                      <ArrowUpRight aria-hidden="true" className="size-4" />
                    </Link>
                  ) : null}
                </div>

                {profile?.description ? (
                  <p className="mt-4 max-w-[70ch] text-sm leading-relaxed text-muted-foreground">
                    {profile.description}
                  </p>
                ) : null}

                <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3 border-t border-border pt-4 text-sm">
                  {profile?.website ? (
                    <div className="flex items-center gap-2">
                      <Globe
                        aria-hidden="true"
                        className="size-3.5 text-muted-foreground"
                      />
                      <dt className="sr-only">{t("website")}</dt>
                      <dd>
                        <a
                          href={profile.website}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary underline-offset-4 hover:underline"
                        >
                          {profile.website.replace(/^https?:\/\//, "")}
                        </a>
                      </dd>
                    </div>
                  ) : null}
                  <div className="flex items-center gap-2">
                    <CalendarDays
                      aria-hidden="true"
                      className="size-3.5 text-muted-foreground"
                    />
                    <dt className="sr-only">{t("company")}</dt>
                    <dd className="text-muted-foreground">
                      {t("activeSince", { date: published })}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </section>

          {similar.length > 0 ? (
            <section className="flex flex-col gap-4">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-h3">{t("similarTitle")}</h2>
                <Link
                  href={marketPath}
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t("seeAll")}
                </Link>
              </div>

              <ul className="divide-y divide-border border-y border-border">
                {similar.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        <Link
                          href={`${detailPath}/${item.id}`}
                          className="underline-offset-4 hover:text-primary hover:underline"
                        >
                          {item.title}
                        </Link>
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.organization.name} · {item.category.name}
                      </p>
                    </div>
                    <Link
                      href={`${detailPath}/${item.id}`}
                      aria-label={
                        kind === "offer" ? t("viewOffer") : t("viewNeed")
                      }
                      className="inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
                    >
                      {kind === "offer" ? t("viewOffer") : t("viewNeed")}
                      <ArrowUpRight aria-hidden="true" className="size-3.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="lg:sticky lg:top-24">
          <div className="flex flex-col gap-4 border border-border border-t-2 border-t-primary bg-surface p-6">
            <div className="flex items-center justify-between gap-3">
              <span className="grid size-10 place-items-center rounded-sm bg-surface-subtle text-muted-foreground">
                <LockKeyhole aria-hidden="true" className="size-5" />
              </span>
              <span className="label-tech">{t("contactTitle")}</span>
            </div>

            <div className="flex flex-col gap-2">
              <h2 className="text-h3">{tDeals("title")}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {tDeals("body")}
              </p>
            </div>

            {profile?.website ? (
              <a
                href={profile.website}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 text-sm text-primary underline-offset-4 hover:underline"
              >
                <Globe aria-hidden="true" className="size-4 shrink-0" />
                <span className="truncate">
                  {profile.website.replace(/^https?:\/\//, "")}
                </span>
              </a>
            ) : null}

            <MarketInterestCta target={interestTarget} />

            <p className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
              {tDeals("note")}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
