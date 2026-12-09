"use client";

import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  Globe,
  LockKeyhole,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { countryName } from "@/features/company/countries";
import { regionName } from "@/features/company/regions";
import { MarketInterestCta } from "@/features/deals/components/market-interest-cta";
import type { IntroRequestTarget } from "@/features/deals/types";
import { CompanyReputationPanel } from "@/features/feedback/components/company-reputation";
import { CertificationBadge } from "@/features/listings/components/certification-badge";
import {
  ListingReputation,
  type ListingReputationData,
} from "@/features/listings/components/listing-reputation";
import type { MarketBlindCompanyProfile } from "@/features/listings/components/market-blind-company";
import {
  asRecord,
  distanceFor,
  formatAttributeValue,
  isVerifiedListing,
  mergeCapacityAttribute,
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
  sortOrder: number;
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
      reputation: ListingReputationData;
    }
  | {
      id: string;
      identified: false;
      blindProfile: MarketBlindCompanyProfile;
      reputation: ListingReputationData;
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
  const definitions = [...listing.category.attributeDefinitions].sort(
    (a, b) => {
      if (a.isRequired !== b.isRequired) {
        return a.isRequired ? -1 : 1;
      }

      return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, locale);
    },
  );
  const attributeRows = mergeCapacityAttribute(
    definitions.map((definition) => ({
      key: definition.key,
      label: definition.name,
      value: formatAttributeValue({
        dataType: definition.dataType,
        unit: definition.unit,
        value: attributes[definition.key],
        locale,
        yes: t("yes"),
        no: t("no"),
      }),
    })),
  );
  const verified = DEMO_MODE && isVerifiedListing(listing.id);
  const company = listing.organization;
  const identifiedCompany = company.identified ? company : null;
  const profile = identifiedCompany?.profile ?? null;
  const blindProfile = company.identified ? null : company.blindProfile;
  const blindCountry = blindProfile?.country
    ? countryName(blindProfile.country, locale)
    : null;
  const blindCertifications = blindProfile?.certifications ?? [];
  const region = identifiedCompany?.profile?.region
    ? regionName(identifiedCompany.profile.region, locale)
    : null;
  const cityRegion = identifiedCompany?.profile
    ? [identifiedCompany.profile.city, region].filter(Boolean).join(" · ")
    : "";

  const marketPath =
    kind === "offer" ? "/market?tab=offers" : "/market?tab=needs";
  const detailPath = kind === "offer" ? "/offers" : "/needs";
  const isOffer = kind === "offer";
  const kindLabel = kind === "offer" ? t("offers") : t("needs");
  const interestTarget: IntroRequestTarget = {
    listing: { kind, id: listing.id, title: listing.title, active: true },
    organization: {
      id: company.id,
      // A identidade da empresa nunca faz parte do mercado. O diálogo usa o
      // rótulo cego quando o nome está vazio.
      name: "",
      slug: "",
      city: null,
      region: null,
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

  const contactPanel = (
    <ContactPanel
      target={interestTarget}
      contactLabel={t("contactTitle")}
      title={tDeals("title")}
      body={tDeals("body")}
      note={tDeals("note")}
    />
  );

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

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-10">
        <div className="flex min-w-0 flex-col gap-6">
          <header className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
            <div
              className={[
                "flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-5 py-3.5 sm:px-7",
                isOffer
                  ? "border-primary/20 bg-primary-muted/50"
                  : "border-warning/20 bg-warning-subtle",
              ].join(" ")}
            >
              <span
                className={[
                  "grid size-8 shrink-0 place-items-center rounded-md",
                  isOffer
                    ? "bg-primary text-primary-foreground"
                    : "bg-warning text-primary-foreground",
                ].join(" ")}
              >
                {isOffer ? (
                  <ArrowUpRight aria-hidden="true" className="size-4" />
                ) : (
                  <ArrowDownLeft aria-hidden="true" className="size-4" />
                )}
              </span>
              <div className="min-w-0">
                <p
                  className={[
                    "text-sm font-semibold",
                    isOffer ? "text-primary" : "text-warning",
                  ].join(" ")}
                >
                  {isOffer ? t("offerCapacityLabel") : t("needCapacityLabel")}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {isOffer ? t("offerCapacityBody") : t("needCapacityBody")}
                </p>
              </div>
            </div>

            <div className="p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                  <span aria-hidden="true" className="h-px w-4 bg-primary/60" />
                  {listing.category.name}
                </span>

                {blindCertifications.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {blindCertifications.map((certification) => (
                      <CertificationBadge key={certification}>
                        {certification}
                      </CertificationBadge>
                    ))}
                  </div>
                ) : null}
              </div>

              <h1 className="mt-4 max-w-[26ch] text-h1 text-balance">
                {listing.title}
              </h1>

              {listing.description ? (
                <p className="mt-4 max-w-[68ch] whitespace-pre-line leading-relaxed text-muted-foreground">
                  {listing.description}
                </p>
              ) : null}

              {availabilityLabel || listing.availabilityNote || published ? (
                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
                  {availabilityLabel ? (
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarClock
                        aria-hidden="true"
                        className="size-3.5 shrink-0"
                      />
                      {availabilityLabel}
                    </span>
                  ) : null}
                  {listing.availabilityNote ? (
                    <span className="leading-relaxed">
                      {listing.availabilityNote}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays
                      aria-hidden="true"
                      className="size-3.5 shrink-0"
                    />
                    {t("publishedOn", { date: published })}
                  </span>
                </div>
              ) : null}

              {identifiedCompany ? (
                <Link
                  href={`/companies/${identifiedCompany.slug}`}
                  className="group mt-6 flex items-center justify-between gap-4 border-t border-border pt-4"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary text-[0.6875rem] font-semibold text-primary-foreground">
                      {monogram(identifiedCompany.name)}
                    </span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold transition-colors group-hover:text-primary">
                          {identifiedCompany.name}
                        </span>
                        <ListingReputation reputation={company.reputation} />
                        {verified ? (
                          <Badge variant="success">
                            <ShieldCheck
                              aria-hidden="true"
                              className="size-3"
                            />
                            {t("verified")}
                          </Badge>
                        ) : null}
                      </span>
                      {cityRegion ? (
                        <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin
                            aria-hidden="true"
                            className="size-3 shrink-0"
                          />
                          <span className="truncate">
                            {cityRegion}
                            {DEMO_MODE
                              ? ` · ${t("distance", {
                                  km: distanceFor(listing.id),
                                })}`
                              : null}
                          </span>
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary">
                    <span className="hidden sm:inline">{t("viewCompany")}</span>
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                  </span>
                </Link>
              ) : (
                <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-md border border-border bg-surface-subtle text-muted-foreground"
                  >
                    <MapPin className="size-3.5" />
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t("country")}:{" "}
                    <span className="font-medium text-foreground">
                      {blindCountry ?? t("countryUnknown")}
                    </span>
                  </span>
                  <ListingReputation reputation={company.reputation} />
                </div>
              )}
            </div>
          </header>

          <div className="lg:hidden">{contactPanel}</div>

          <CompanyReputationPanel reputation={company.reputation} />

          <section className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-h3">{t("technicalAttributes")}</h2>
              <Badge variant="neutral">
                {t("attributeCount", { count: attributeRows.length })}
              </Badge>
            </div>

            {attributeRows.length > 0 ? (
              <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {attributeRows.map((attribute) => (
                  <div
                    key={attribute.key}
                    className="min-w-0 rounded-lg border border-border bg-background/60 px-3 py-2.5"
                  >
                    <dt className="text-[0.6875rem] leading-snug font-medium tracking-[0.05em] text-muted-foreground uppercase">
                      {attribute.label}
                    </dt>
                    <dd className="mt-1 text-[0.9375rem] leading-snug font-semibold break-words text-foreground tabular-nums">
                      {attribute.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </section>

          {identifiedCompany && (profile?.description || profile?.website) ? (
            <section className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6">
              <h2 className="text-h3">{t("aboutCompany")}</h2>

              {profile?.description ? (
                <p className="mt-3 max-w-[70ch] text-sm leading-relaxed text-muted-foreground">
                  {profile.description}
                </p>
              ) : null}

              {profile?.website ? (
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  <Globe aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">
                    {profile.website.replace(/^https?:\/\//, "")}
                  </span>
                </a>
              ) : null}
            </section>
          ) : null}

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

              <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
                {similar.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`${detailPath}/${item.id}`}
                      className="group flex items-center justify-between gap-4 px-4 py-4 transition-colors hover:bg-surface-subtle sm:px-5"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                          {item.title}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                          {item.organization.name} · {item.category.name}
                        </span>
                      </span>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="hidden lg:sticky lg:top-24 lg:block">
          {contactPanel}
        </aside>
      </div>
    </div>
  );
}

function ContactPanel({
  target,
  contactLabel,
  title,
  body,
  note,
}: {
  target: IntroRequestTarget;
  contactLabel: string;
  title: string;
  body: string;
  note: string;
}) {
  return (
    <div className="rounded-xl border border-border border-t-2 border-t-primary bg-surface p-5 shadow-xs sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="grid size-9 place-items-center rounded-md bg-surface-subtle text-muted-foreground">
          <LockKeyhole aria-hidden="true" className="size-4" />
        </span>
        <span className="label-tech">{contactLabel}</span>
      </div>

      <h2 className="mt-4 text-h3">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {body}
      </p>

      <div className="mt-5 [&>button]:w-full">
        <MarketInterestCta target={target} />
      </div>

      <p className="mt-4 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
        {note}
      </p>
    </div>
  );
}
