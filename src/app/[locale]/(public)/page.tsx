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

  return (
    <main>
      <section className="border-b border-border bg-surface">
        <div className="mx-auto grid max-w-[78rem] items-center gap-10 px-5 pt-10 sm:px-8 sm:pt-14 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] lg:gap-14 lg:pt-16 xl:gap-20">
          <div className="flex flex-col pb-2 lg:pb-16">
            <p className="label-tech flex items-center gap-3">
              <span aria-hidden="true" className="h-0.5 w-8 bg-primary" />
              {t("eyebrow")}
            </p>

            <h1 className="mt-5 max-w-[15ch] text-display">{t("title")}</h1>

            <p className="mt-5 max-w-[44ch] text-lg leading-relaxed text-muted-foreground sm:text-xl">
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

            <div className="mt-10 grid max-w-xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-t border-border-strong pt-5 text-center text-[0.625rem] leading-snug font-semibold tracking-[0.06em] text-muted-foreground uppercase sm:flex sm:gap-3 sm:text-[0.6875rem] sm:tracking-[0.1em]">
              <span className="min-w-0 sm:shrink-0">
                {t("boardSupplyLabel")}
              </span>
              <span
                aria-hidden="true"
                className="hidden h-px flex-1 bg-border-strong sm:block"
              />
              <span className="inline-flex shrink-0 items-center justify-self-center gap-1.5 bg-accent px-2 py-1 text-accent-foreground">
                <ArrowDownUp aria-hidden="true" className="size-3.5" />
                {t("boardMatch")}
              </span>
              <span
                aria-hidden="true"
                className="hidden h-px flex-1 bg-border-strong sm:block"
              />
              <span className="min-w-0 sm:shrink-0 sm:text-right">
                {t("boardDemandLabel")}
              </span>
            </div>
          </div>

          <figure className="-mx-5 sm:-mx-8 lg:mx-0 lg:pb-10">
            <div className="relative overflow-hidden bg-surface-subtle">
              <Image
                src="/images/cnc-machining.webp"
                alt={t("imageAlt")}
                width={1600}
                height={817}
                sizes="(min-width: 1024px) 46vw, 100vw"
                loading="eager"
                fetchPriority="high"
                className="h-auto w-full object-cover"
              />
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 h-1 w-24 bg-accent"
              />
            </div>
            <figcaption className="flex items-start gap-3 px-5 pt-3 pb-8 text-xs leading-relaxed text-muted-foreground sm:px-8 lg:px-0 lg:pb-0">
              <span
                aria-hidden="true"
                className="mt-2 h-px w-5 shrink-0 bg-accent"
              />
              {t("imageCaption")}
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="border-b border-border">
        <div className="mx-auto max-w-[78rem] px-5 py-(--section-y) sm:px-8">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
            <div className="flex flex-col items-start">
              <span aria-hidden="true" className="h-1 w-10 bg-primary" />
              <h2 className="mt-6 max-w-[16ch] text-h2">
                {t("categoriesTitle")}
              </h2>
              <p className="mt-3 max-w-[42ch] text-muted-foreground">
                {t("categoriesBody")}
              </p>
              <Link
                href="/offers"
                className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("categoriesCta")}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </div>

            <ul className="border-t border-border-strong">
              {categories.map((category, index) => (
                <li
                  key={category.name}
                  className="grid gap-2 border-b border-border py-6 sm:grid-cols-[3rem_minmax(0,1fr)] sm:items-baseline sm:gap-6 sm:py-7"
                >
                  <span className="font-heading text-sm font-semibold text-muted-foreground tabular-nums">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-h3">{category.name}</h3>
                    <p className="mt-2 max-w-[58ch] text-sm leading-relaxed text-muted-foreground">
                      {category.body}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section
        id="how-it-works"
        className="scroll-mt-20 border-b border-border bg-surface"
      >
        <div className="mx-auto max-w-[78rem] px-5 py-(--section-y) sm:px-8">
          <div className="max-w-[54ch]">
            <h2 className="text-h2">{t("howTitle")}</h2>
            <p className="mt-3 text-muted-foreground">{t("howBody")}</p>
          </div>

          <ol className="mt-10 grid border-y border-border sm:grid-cols-3">
            {steps.map((step, index) => (
              <li
                key={step.title}
                className="border-b border-border p-6 last:border-b-0 sm:border-r sm:border-b-0 sm:p-8 sm:last:border-r-0"
              >
                <span className="font-heading text-4xl leading-none font-semibold text-primary tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-5 text-h3">{step.title}</h3>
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
          <div className="grid border border-border lg:grid-cols-2">
            <article className="flex flex-col gap-5 bg-surface p-7 sm:p-10">
              <span aria-hidden="true" className="h-1 w-10 bg-primary" />
              <h2 className="max-w-[18ch] text-h2">{t("supplyTitle")}</h2>
              <p className="max-w-[46ch] text-muted-foreground">
                {t("supplyBody")}
              </p>
              <Link
                href="/sign-up"
                className={buttonVariants({
                  variant: "outline",
                  className: "mt-3 w-fit",
                })}
              >
                {t("supplyCta")}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </article>

            <article className="flex flex-col gap-5 bg-primary p-7 text-primary-foreground sm:p-10">
              <span aria-hidden="true" className="h-1 w-10 bg-accent" />
              <h2 className="max-w-[18ch] text-h2 text-primary-foreground">
                {t("demandTitle")}
              </h2>
              <p className="max-w-[46ch] text-primary-muted">
                {t("demandBody")}
              </p>
              <Link
                href="/offers"
                className="mt-3 inline-flex h-10 w-fit items-center justify-center gap-2 rounded-md bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle"
              >
                {t("demandCta")}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </article>
          </div>
        </div>
      </section>

      <section className="bg-foreground text-background">
        <div className="mx-auto grid max-w-[78rem] gap-8 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <span aria-hidden="true" className="block h-1 w-10 bg-accent" />
            <h2 className="mt-6 max-w-[24ch] text-h2 text-background">
              {t("ctaTitle")}
            </h2>
            <p className="mt-3 max-w-[54ch] text-background/80">
              {t("ctaBody")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/sign-up"
              className="inline-flex h-11 items-center justify-center rounded-md bg-surface px-5 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle"
            >
              {t("ctaPrimary")}
            </Link>
            <Link
              href="/offers"
              className="inline-flex h-11 items-center justify-center rounded-md border border-background/40 px-5 text-sm font-medium text-background transition-colors hover:bg-background/10"
            >
              {t("ctaSecondary")}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
