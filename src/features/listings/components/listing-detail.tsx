"use client";

import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CalendarDays,
  Globe,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  asRecord,
  distanceFor,
  formatAttributeValue,
  isVerifiedListing,
  monogram,
} from "@/features/listings/format";
import { Link } from "@/i18n/navigation";
import { DEMO_MODE } from "@/lib/demo";

type AttributeDefinition = {
  key: string;
  name: string;
  dataType: string;
  unit: string | null;
  isRequired: boolean;
};

export type ListingDetailData = {
  id: string;
  title: string;
  description: string | null;
  attributes: unknown;
  createdAt: string | Date;
  category: {
    name: string;
    slug: string;
    attributeDefinitions: AttributeDefinition[];
  };
  organization: {
    name: string;
    slug: string;
    metadata: string | null;
    profile: {
      description: string | null;
      website: string | null;
      location: string | null;
    } | null;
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

function parseMetadata(value: string | null): Record<string, unknown> {
  if (!value) {
    return {};
  }

  try {
    const parsed = JSON.parse(value);

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }

    return {};
  } catch {
    return {};
  }
}

export default function ListingDetail({
  kind,
  listing,
  similar,
  locale,
}: Props) {
  const t = useTranslations("Public");
  const attributes = asRecord(listing.attributes);
  const definitions = listing.category.attributeDefinitions;
  const verified = DEMO_MODE && isVerifiedListing(listing.id);
  const company = listing.organization;
  const profile = company.profile;
  const metadata = parseMetadata(company.metadata);
  const contactEmail =
    typeof metadata.contactEmail === "string" ? metadata.contactEmail : null;
  const contactPhone =
    typeof metadata.contactPhone === "string" ? metadata.contactPhone : null;

  const marketPath =
    kind === "offer" ? "/market?tab=offers" : "/market?tab=needs";
  const detailPath = kind === "offer" ? "/offers" : "/needs";
  const kindLabel = kind === "offer" ? t("offers") : t("needs");
  const published = new Intl.DateTimeFormat(
    locale === "pt" ? "pt-PT" : "en-GB",
    { dateStyle: "long" },
  ).format(new Date(listing.createdAt));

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

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-12">
        <div className="flex min-w-0 flex-col gap-8">
          <header className="flex flex-col gap-4 border-b border-border pb-8">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{listing.category.name}</Badge>
              <Badge variant="success">
                {kind === "offer" ? t("available") : t("lookingFor")}
              </Badge>
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <CalendarDays aria-hidden="true" className="size-3.5" />
                {t("publishedOn", { date: published })}
              </span>
            </div>

            <h1 className="max-w-[24ch] text-h1">{listing.title}</h1>

            {listing.description ? (
              <p className="max-w-[68ch] whitespace-pre-line text-muted-foreground">
                {listing.description}
              </p>
            ) : null}
          </header>

          <section className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-h3">{t("technicalAttributes")}</h2>
              <span className="text-xs text-muted-foreground">
                {t("attributeCount", { count: definitions.length })}
              </span>
            </div>

            <dl className="grid gap-3 sm:grid-cols-2">
              {definitions.map((definition) => {
                const value = attributes[definition.key];

                return (
                  <div
                    key={definition.key}
                    className="rounded-lg border border-border bg-surface p-4 shadow-xs"
                  >
                    <dt className="flex items-center gap-2 text-xs font-medium tracking-[0.04em] text-muted-foreground uppercase">
                      {definition.name}
                      {definition.isRequired ? (
                        <span aria-hidden="true" className="text-danger">
                          *
                        </span>
                      ) : null}
                    </dt>
                    <dd className="mt-1.5 text-sm font-medium text-foreground">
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

            <div className="rounded-lg border border-border bg-surface p-5 shadow-xs sm:p-6">
              <div className="flex flex-wrap items-start gap-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-md bg-primary text-sm font-semibold text-primary-foreground">
                  {monogram(company.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-h3">{company.name}</h3>
                    {verified ? (
                      <Badge variant="success">
                        <ShieldCheck aria-hidden="true" className="size-3" />
                        {t("verified")}
                      </Badge>
                    ) : null}
                  </div>
                  {profile?.location ? (
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                      <MapPin aria-hidden="true" className="size-3.5" />
                      {profile.location}
                      {DEMO_MODE
                        ? ` · ${t("distance", { km: distanceFor(listing.id) })}`
                        : null}
                    </p>
                  ) : null}
                </div>
                <Link
                  href={`/companies/${company.slug}`}
                  className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t("viewCompany")}
                  <ArrowUpRight aria-hidden="true" className="size-4" />
                </Link>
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
                  <Building2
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

              <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
                {similar.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        <Link
                          href={`${detailPath}/${item.id}`}
                          className="hover:text-primary"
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

        <aside className="lg:sticky lg:top-6">
          <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="grid size-10 place-items-center rounded-md bg-surface-subtle text-muted-foreground">
                <Mail aria-hidden="true" className="size-5" />
              </span>
              <Badge variant="outline">{t("contactTitle")}</Badge>
            </div>

            <div className="flex flex-col gap-2">
              <h2 className="text-h3">{t("contactCompany")}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {t("contactBody")}
              </p>
            </div>

            <div className="flex flex-col gap-2.5 text-sm">
              {contactEmail ? (
                <a
                  href={`mailto:${contactEmail}`}
                  className="flex items-center gap-2 text-primary underline-offset-4 hover:underline"
                >
                  <Mail aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">{contactEmail}</span>
                </a>
              ) : null}

              {contactPhone ? (
                <p className="flex items-center gap-2">
                  <Phone
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                  {contactPhone}
                </p>
              ) : null}

              {profile?.website ? (
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 text-primary underline-offset-4 hover:underline"
                >
                  <Globe aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">
                    {profile.website.replace(/^https?:\/\//, "")}
                  </span>
                </a>
              ) : null}
            </div>

            {contactEmail ? (
              <a
                href={`mailto:${contactEmail}`}
                className={buttonVariants({ size: "lg" })}
              >
                <Mail aria-hidden="true" className="size-4" />
                {t("sendEmail")}
              </a>
            ) : null}

            <p className="border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
              {t("contactDirectNote")}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
