import { ArrowDownUp, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { publicPageMetadata } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Metadata" });

  return publicPageMetadata({
    locale,
    path: "/",
    title: t("title"),
    description: t("description"),
  });
}

export default async function HomePage() {
  const t = await getTranslations("HomePage");

  const steps = [
    { title: t("step1Title"), body: t("step1Body") },
    { title: t("step2Title"), body: t("step2Body") },
    { title: t("step3Title"), body: t("step3Body") },
  ];

  const categories = [
    { name: t("cat1Name"), body: t("cat1Body") },
    { name: t("cat2Name"), body: t("cat2Body") },
    { name: t("cat3Name"), body: t("cat3Body") },
  ];

  const metrics = [
    { value: t("metricCompaniesValue"), label: t("metricCompanies") },
    { value: t("metricOffersValue"), label: t("metricOffers") },
    { value: t("metricCapacityValue"), label: t("metricCapacity") },
    { value: t("metricMatchesValue"), label: t("metricMatches") },
  ];

  return (
    <main>
      <section className="border-b border-border">
        <div className="mx-auto grid max-w-[78rem] gap-12 px-5 pt-12 pb-16 sm:px-8 sm:pt-16 xl:grid-cols-[1.2fr_0.8fr] xl:items-center xl:gap-16 xl:pt-20 xl:pb-24">
          <div>
            <p className="label-tech flex items-center gap-3">
              <span aria-hidden="true" className="h-px w-7 bg-accent" />
              {t("eyebrow")}
            </p>
            <h1 className="mt-5 max-w-[20ch] text-display">{t("title")}</h1>
            <p className="mt-5 max-w-[46ch] text-lg leading-relaxed text-muted-foreground">
              {t("subtitle")}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/offers" className={buttonVariants({ size: "lg" })}>
                {t("browseOffers")}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <Link
                href="/needs"
                className={buttonVariants({ variant: "outline", size: "lg" })}
              >
                {t("browseNeeds")}
              </Link>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
            <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-3">
              <span className="font-heading text-sm font-semibold">
                {t("boardTitle")}
              </span>
              <span className="inline-flex items-center gap-2 text-xs font-medium text-success">
                <span aria-hidden="true" className="size-2 bg-success" />
                {t("boardStatus")}
              </span>
            </div>

            <div className="grid-paper p-5 sm:p-6">
              <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
                <span className="label-tech">{t("boardSupplyLabel")}</span>
                <ul className="mt-3 flex flex-col divide-y divide-border">
                  {[
                    [t("boardSupply1"), t("boardSupply1Meta")],
                    [t("boardSupply2"), t("boardSupply2Meta")],
                    [t("boardSupply3"), t("boardSupply3Meta")],
                  ].map(([name, meta]) => (
                    <li
                      key={name}
                      className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0"
                    >
                      <span className="text-sm font-medium">{name}</span>
                      <span className="text-right text-xs text-muted-foreground">
                        {meta}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="relative my-4 flex items-center justify-center">
                <span
                  aria-hidden="true"
                  className="absolute inset-x-6 top-1/2 h-px bg-border-strong"
                />
                <span className="relative z-10 inline-flex items-center gap-2 rounded-sm border border-accent/50 bg-accent-subtle px-2.5 py-1 text-[0.6875rem] font-semibold tracking-[0.08em] text-accent-foreground uppercase">
                  <ArrowDownUp aria-hidden="true" className="size-3" />
                  {t("boardMatch")}
                </span>
              </div>

              <div className="rounded-md border border-border bg-surface p-4 shadow-xs">
                <span className="label-tech">{t("boardDemandLabel")}</span>
                <ul className="mt-3 flex flex-col divide-y divide-border">
                  {[
                    [t("boardDemand1"), t("boardDemand1Meta")],
                    [t("boardDemand2"), t("boardDemand2Meta")],
                    [t("boardDemand3"), t("boardDemand3Meta")],
                  ].map(([name, meta]) => (
                    <li
                      key={name}
                      className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0"
                    >
                      <span className="text-sm font-medium">{name}</span>
                      <span className="text-right text-xs text-muted-foreground">
                        {meta}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-border bg-surface">
        <dl className="mx-auto grid max-w-[78rem] grid-cols-2 divide-x divide-border px-5 sm:px-8 md:grid-cols-4">
          {metrics.map((metric) => (
            <div key={metric.label} className="px-4 py-6 sm:px-6">
              <dd className="font-heading text-2xl font-semibold tracking-tight">
                {metric.value}
              </dd>
              <dt className="mt-1 text-xs text-muted-foreground">
                {metric.label}
              </dt>
            </div>
          ))}
        </dl>
      </section>

      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-[78rem] px-5 py-(--section-y) sm:px-8">
          <div className="grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
            <article className="flex flex-col justify-between gap-8 rounded-lg border border-border bg-background p-7 shadow-xs sm:p-9">
              <div className="flex flex-col gap-4">
                <span aria-hidden="true" className="h-0.5 w-10 bg-accent" />
                <h2 className="text-h2">{t("supplyTitle")}</h2>
                <p className="max-w-[46ch] text-muted-foreground">
                  {t("supplyBody")}
                </p>
              </div>
              <Link
                href="/sign-up"
                className={buttonVariants({
                  variant: "outline",
                  className: "w-fit",
                })}
              >
                {t("supplyCta")}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </article>

            <article className="flex flex-col justify-between gap-8 rounded-lg border border-primary bg-primary p-7 text-primary-foreground sm:p-9">
              <div className="flex flex-col gap-4">
                <span aria-hidden="true" className="h-0.5 w-10 bg-accent" />
                <h2 className="text-h2 text-primary-foreground">
                  {t("demandTitle")}
                </h2>
                <p className="max-w-[46ch] text-primary-muted">
                  {t("demandBody")}
                </p>
              </div>
              <Link
                href="/offers"
                className={buttonVariants({
                  variant: "accent",
                  className: "w-fit",
                })}
              >
                {t("demandCta")}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </article>
          </div>
        </div>
      </section>

      <figure className="border-b border-border">
        <div className="mx-auto max-w-[78rem] px-5 py-10 sm:px-8 sm:py-12">
          <div className="overflow-hidden rounded-lg border border-border bg-surface">
            <Image
              src="/images/cnc-machining.webp"
              alt={t("imageAlt")}
              width={1600}
              height={817}
              sizes="(min-width: 1280px) 1248px, 100vw"
              loading="eager"
              className="h-auto w-full object-cover"
            />
          </div>
          <figcaption className="mt-3 text-xs text-muted-foreground">
            {t("imageCaption")}
          </figcaption>
        </div>
      </figure>

      <section
        id="how-it-works"
        className="scroll-mt-20 border-b border-border"
      >
        <div className="mx-auto max-w-[78rem] px-5 py-(--section-y) sm:px-8">
          <div className="max-w-[54ch]">
            <h2 className="text-h2">{t("howTitle")}</h2>
            <p className="mt-3 text-muted-foreground">{t("howBody")}</p>
          </div>

          <ol className="mt-10 grid gap-8 sm:grid-cols-3 sm:gap-0">
            {steps.map((step, index) => (
              <li
                key={step.title}
                className="border-t border-border-strong pt-5 sm:border-t-0 sm:border-l sm:border-border sm:pt-0 sm:pl-6 sm:first:border-l-0 sm:first:pl-0"
              >
                <span className="font-heading text-sm font-semibold text-primary tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-4 text-h3">{step.title}</h3>
                <p className="mt-2 max-w-[34ch] text-sm leading-relaxed text-muted-foreground">
                  {step.body}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-b border-border">
        <div className="mx-auto max-w-[78rem] px-5 py-(--section-y) sm:px-8">
          <h2 className="max-w-[22ch] text-h2">{t("categoriesTitle")}</h2>
          <p className="mt-3 max-w-[54ch] text-muted-foreground">
            {t("categoriesBody")}
          </p>

          <ul className="mt-10 border-t border-border-strong">
            {categories.map((category) => (
              <li
                key={category.name}
                className="grid gap-2 border-b border-border py-6 sm:grid-cols-[0.7fr_1.3fr] sm:items-baseline sm:gap-8"
              >
                <h3 className="text-h3">{category.name}</h3>
                <p className="max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
                  {category.body}
                </p>
              </li>
            ))}
          </ul>

          <Link
            href="/offers"
            className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("categoriesCta")}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </section>

      <section className="bg-primary text-primary-foreground">
        <div className="mx-auto grid max-w-[78rem] gap-8 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <span aria-hidden="true" className="block h-1 w-10 bg-accent" />
            <h2 className="mt-6 max-w-[24ch] text-h2 text-primary-foreground">
              {t("ctaTitle")}
            </h2>
            <p className="mt-3 max-w-[54ch] text-primary-muted">
              {t("ctaBody")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/sign-up"
              className={buttonVariants({ variant: "accent" })}
            >
              {t("ctaPrimary")}
            </Link>
            <Link
              href="/offers"
              className="inline-flex h-10 items-center justify-center rounded-md border border-primary-foreground/30 px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-foreground/10"
            >
              {t("ctaSecondary")}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
