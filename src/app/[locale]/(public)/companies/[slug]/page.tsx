import {
  ArrowLeft,
  ArrowUpRight,
  Globe,
  LockKeyhole,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache, Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { monogram } from "@/features/listings/format";
import { Link } from "@/i18n/navigation";
import { DEMO_MODE } from "@/lib/demo";
import {
  noIndexMetadata,
  publicPageMetadata,
  truncateDescription,
} from "@/lib/seo";
import { createCaller } from "@/server/api/caller";
import { auth } from "@/server/auth";

type Props = {
  params: Promise<{ locale: string; slug: string }>;
};

const loadCompany = cache(async (slug: string) => {
  const caller = await createCaller();
  return caller.company.bySlug({ slug });
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  const company = await loadCompany(slug);

  if (!company) {
    return noIndexMetadata(t("companyNotFound"));
  }

  return publicPageMetadata({
    locale,
    path: `/companies/${company.slug}`,
    title: company.name,
    description: truncateDescription(
      company.profile?.description,
      t("companyFallbackDescription"),
    ),
    type: "website",
  });
}

export default function CompanyPage({ params }: Props) {
  return (
    <main className="mx-auto w-full max-w-[64rem] px-5 py-8 sm:px-8 sm:py-12">
      <Suspense
        fallback={
          <div className="h-40 animate-pulse rounded-md bg-surface-subtle" />
        }
      >
        <CompanyContent params={params} />
      </Suspense>
    </main>
  );
}

async function CompanyContent({ params }: Props) {
  const { slug } = await params;
  const t = await getTranslations("Public");
  const company = await loadCompany(slug);

  if (!company) {
    notFound();
  }

  const session = await auth.api.getSession({ headers: await headers() });
  const isAuthenticated = Boolean(session?.user);
  const contactHref = isAuthenticated
    ? `/matches?company=${company.slug}`
    : `/sign-in?next=${encodeURIComponent(`/companies/${company.slug}`)}`;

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
            <span className="grid size-16 shrink-0 place-items-center rounded-sm bg-primary font-heading text-lg font-semibold text-primary-foreground sm:size-20">
              {monogram(company.name)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-h1">{company.name}</h1>
                {DEMO_MODE ? (
                  <Badge variant="success">
                    <ShieldCheck aria-hidden="true" className="size-3" />
                    {t("verified")}
                  </Badge>
                ) : null}
              </div>
              {company.profile?.location ? (
                <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <MapPin aria-hidden="true" className="size-3.5" />
                  {company.profile.location}
                </p>
              ) : null}
            </div>
          </div>

          {company.profile?.description ? (
            <p className="max-w-[70ch] whitespace-pre-line leading-relaxed text-muted-foreground">
              {company.profile.description}
            </p>
          ) : null}

          {company.profile?.website ? (
            <a
              href={company.profile.website}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-fit items-center gap-2 text-sm text-primary underline-offset-4 hover:underline"
            >
              <Globe aria-hidden="true" className="size-4" />
              {company.profile.website.replace(/^https?:\/\//, "")}
            </a>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 border border-border border-t-2 border-t-primary bg-surface p-5">
          <div className="flex items-center gap-2">
            <LockKeyhole
              aria-hidden="true"
              className="size-4 text-muted-foreground"
            />
            <p className="text-sm font-semibold">
              {isAuthenticated
                ? t("contactLockedTitle")
                : t("contactGuestTitle")}
            </p>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {isAuthenticated ? t("contactLockedBody") : t("contactGuestBody")}
          </p>
          <Link
            href={contactHref}
            className="mt-1 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {isAuthenticated ? t("contactLockedCta") : t("contactGuestCta")}
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
      </header>

      <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
        <section className="flex flex-col">
          <h2 className="border-b border-border-strong pb-3 text-h3">
            {t("activeOffers")}
          </h2>
          {company.offers.length === 0 ? (
            <p className="py-5 text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {company.offers.map((offer) => (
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
          {company.needs.length === 0 ? (
            <p className="py-5 text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {company.needs.map((need) => (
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
    </div>
  );
}
