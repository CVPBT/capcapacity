import { ArrowLeft, ArrowUpRight, LockKeyhole } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache, Suspense } from "react";
import { CompanyReputationPanel } from "@/features/feedback/components/company-reputation";
import { MarketBlindCompany } from "@/features/listings/components/market-blind-company";
import { Link } from "@/i18n/navigation";
import { noIndexMetadata } from "@/lib/seo";
import { createCaller } from "@/server/api/caller";
import { requireSession } from "@/server/auth/session";

type Props = {
  params: Promise<{ locale: string; slug: string }>;
};

const loadCompany = cache(async (slug: string) => {
  const caller = await createCaller();
  return caller.company.bySlug({ slug });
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
  const company = await loadCompany(slug);

  if (!company) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-8">
      <Link
        href="/market"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-3.5" />
        {t("backToMarket")}
      </Link>

      <header className="border-b border-border pb-8">
        <div className="flex items-start gap-4 sm:gap-5">
          <span className="grid size-16 shrink-0 place-items-center rounded-sm border border-border-strong bg-surface-subtle text-muted-foreground sm:size-20">
            <LockKeyhole aria-hidden="true" className="size-6" />
          </span>
          <div className="min-w-0">
            <h1 className="text-h1">{t("blindCompanyLabel")}</h1>
            <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
              {t("blindCompanyBody")}
            </p>
          </div>
        </div>

        <MarketBlindCompany
          profile={company.blindProfile}
          className="mt-5 max-w-xl"
        />
      </header>

      <CompanyReputationPanel reputation={company.reputation} />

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

function CompanySkeleton() {
  return (
    <div
      aria-hidden="true"
      className="h-40 animate-pulse rounded-md bg-surface-subtle motion-reduce:animate-none"
    />
  );
}
