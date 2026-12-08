import {
  ArrowLeft,
  ArrowUpRight,
  Globe,
  LockKeyhole,
  MapPin,
  ShieldCheck,
  Star,
} from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache, Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { regionName } from "@/features/company/regions";
import { MarketBlindCompany } from "@/features/listings/components/market-blind-company";
import { monogram } from "@/features/listings/format";
import { Link } from "@/i18n/navigation";
import { DEMO_MODE } from "@/lib/demo";
import { noIndexMetadata } from "@/lib/seo";
import { createCaller } from "@/server/api/caller";
import { requireSession } from "@/server/auth/session";

type Props = {
  params: Promise<{ locale: string; slug: string }>;
};

const loadCompany = cache(async (slug: string) => {
  const caller = await createCaller();
  const company = await caller.company.bySlug({ slug });

  if (!company) {
    return null;
  }

  const feedback = await caller.feedback.companySummary({
    organizationId: company.id,
  });

  return { company, feedback };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return noIndexMetadata(t("privateCompanyTitle"));
}

export default function CompanyPage({ params }: Props) {
  return (
    <div className="mx-auto w-full max-w-[64rem]">
      <Suspense fallback={<CompanySkeleton />}>
        <CompanyContent params={params} />
      </Suspense>
    </div>
  );
}

async function CompanyContent({ params }: Props) {
  const { locale, slug } = await params;
  await requireSession(locale, `/companies/${slug}`);
  const t = await getTranslations("Public");
  const tFeedback = await getTranslations("Feedback");
  const loaded = await loadCompany(slug);

  if (!loaded) {
    notFound();
  }

  const { company, feedback } = loaded;
  const identifiedCompany = company.identified ? company : null;
  const region = identifiedCompany?.profile?.region
    ? regionName(identifiedCompany.profile.region, locale)
    : null;
  const cityRegion = identifiedCompany?.profile
    ? [identifiedCompany.profile.city, region].filter(Boolean).join(" · ")
    : "";
  const ratingFormat = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const dimensions = [
    {
      key: "communication",
      label: tFeedback("company.dimensions.communication"),
      value: feedback.dimensions.communication,
    },
    {
      key: "quality",
      label: tFeedback("company.dimensions.quality"),
      value: feedback.dimensions.quality,
    },
    {
      key: "timeliness",
      label: tFeedback("company.dimensions.timeliness"),
      value: feedback.dimensions.timeliness,
    },
  ].flatMap((dimension) =>
    dimension.value === null ? [] : [{ ...dimension, value: dimension.value }],
  );

  const contactHref = identifiedCompany
    ? `/matches?company=${identifiedCompany.slug}`
    : null;

  return (
    <div className="flex flex-col gap-8">
      <Link
        href="/market"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-3.5" />
        {t("backToMarket")}
      </Link>

      <header className="grid gap-8 border-b border-border pb-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-12">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex items-start gap-4 sm:gap-5">
            {identifiedCompany ? (
              <span className="grid size-16 shrink-0 place-items-center rounded-sm bg-primary font-heading text-lg font-semibold text-primary-foreground sm:size-20">
                {monogram(identifiedCompany.name)}
              </span>
            ) : (
              <span className="grid size-16 shrink-0 place-items-center rounded-sm border border-border-strong bg-surface-subtle text-muted-foreground sm:size-20">
                <LockKeyhole aria-hidden="true" className="size-6" />
              </span>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-h1">
                  {identifiedCompany?.name ?? t("blindCompanyLabel")}
                </h1>
                {identifiedCompany && DEMO_MODE ? (
                  <Badge variant="success">
                    <ShieldCheck aria-hidden="true" className="size-3" />
                    {t("verified")}
                  </Badge>
                ) : null}
              </div>
              {cityRegion ? (
                <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <MapPin aria-hidden="true" className="size-3.5" />
                  {cityRegion}
                </p>
              ) : null}
            </div>
          </div>

          {identifiedCompany?.profile?.description ? (
            <p className="max-w-[70ch] whitespace-pre-line leading-relaxed text-muted-foreground">
              {identifiedCompany.profile.description}
            </p>
          ) : null}

          {identifiedCompany?.profile?.website ? (
            <a
              href={identifiedCompany.profile.website}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-fit items-center gap-2 text-sm text-primary underline-offset-4 hover:underline"
            >
              <Globe aria-hidden="true" className="size-4" />
              {identifiedCompany.profile.website.replace(/^https?:\/\//, "")}
            </a>
          ) : null}

          {!company.identified ? (
            <MarketBlindCompany
              profile={company.blindProfile}
              reputation={{
                average: feedback.averageOverall,
                count: feedback.count,
                published: feedback.published,
              }}
            />
          ) : null}
        </div>

        <div className="flex flex-col gap-4">
          {contactHref ? (
            <div className="flex flex-col gap-3 border border-border border-t-2 border-t-primary bg-surface p-5">
              <div className="flex items-center gap-2">
                <LockKeyhole
                  aria-hidden="true"
                  className="size-4 text-muted-foreground"
                />
                <p className="text-sm font-semibold">
                  {t("contactLockedTitle")}
                </p>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {t("contactLockedBody")}
              </p>
              <Link
                href={contactHref}
                className="mt-1 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("contactLockedCta")}
                <ArrowUpRight aria-hidden="true" className="size-3.5" />
              </Link>
            </div>
          ) : null}

          <section
            aria-labelledby="company-reputation-title"
            className="border border-border bg-surface p-5"
          >
            <div className="flex items-center gap-2">
              <Star
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
              <h2
                id="company-reputation-title"
                className="text-sm font-semibold"
              >
                {tFeedback("company.title")}
              </h2>
            </div>

            {feedback.published && feedback.averageOverall !== null ? (
              <div className="mt-3 flex flex-col gap-3">
                <div className="flex items-baseline gap-2">
                  <p className="font-heading text-3xl font-semibold tabular-nums">
                    {ratingFormat.format(feedback.averageOverall)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {tFeedback("company.outOfFive")}
                  </p>
                </div>
                <p className="text-xs text-muted-foreground">
                  {tFeedback("company.count", { count: feedback.count })}
                </p>

                {dimensions.length > 0 ? (
                  <dl className="flex flex-col gap-1.5 border-t border-border pt-3 text-xs">
                    {dimensions.map((dimension) => (
                      <div
                        key={dimension.key}
                        className="flex items-center justify-between gap-3"
                      >
                        <dt className="text-muted-foreground">
                          {dimension.label}
                        </dt>
                        <dd className="font-medium tabular-nums">
                          {ratingFormat.format(dimension.value)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : null}

                <p className="text-[0.6875rem] leading-relaxed text-muted-foreground">
                  {tFeedback("company.anonymousNote")}
                </p>
              </div>
            ) : (
              <div className="mt-3 flex flex-col gap-1">
                <p className="text-sm font-medium">
                  {tFeedback("company.notEnoughTitle")}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {tFeedback("company.notEnoughBody")}
                </p>
              </div>
            )}
          </section>
        </div>
      </header>

      {identifiedCompany ? (
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
          <section className="flex flex-col">
            <h2 className="border-b border-border-strong pb-3 text-h3">
              {t("activeOffers")}
            </h2>
            {identifiedCompany.offers.length === 0 ? (
              <p className="py-5 text-sm text-muted-foreground">{t("empty")}</p>
            ) : (
              <ul className="divide-y divide-border">
                {identifiedCompany.offers.map((offer) => (
                  <li
                    key={offer.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        <Link
                          href={`/offers/${offer.id}`}
                          className="underline-offset-4 hover:text-primary hover:underline"
                        >
                          {offer.title}
                        </Link>
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {offer.category.name}
                      </p>
                    </div>
                    <Link
                      href={`/offers/${offer.id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {t("viewOffer")}
                      <ArrowUpRight aria-hidden="true" className="size-3" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="flex flex-col">
            <h2 className="border-b border-border-strong pb-3 text-h3">
              {t("activeNeeds")}
            </h2>
            {identifiedCompany.needs.length === 0 ? (
              <p className="py-5 text-sm text-muted-foreground">{t("empty")}</p>
            ) : (
              <ul className="divide-y divide-border">
                {identifiedCompany.needs.map((need) => (
                  <li
                    key={need.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        <Link
                          href={`/needs/${need.id}`}
                          className="underline-offset-4 hover:text-primary hover:underline"
                        >
                          {need.title}
                        </Link>
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {need.category.name}
                      </p>
                    </div>
                    <Link
                      href={`/needs/${need.id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {t("viewNeed")}
                      <ArrowUpRight aria-hidden="true" className="size-3" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}

function CompanySkeleton() {
  return (
    <div
      aria-hidden="true"
      className="h-40 animate-pulse rounded-md bg-surface-subtle motion-reduce:animate-none"
    />
  );
}
