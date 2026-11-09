import { LockKeyhole, Radar, ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import LocaleSwitcher from "@/components/locale-switcher";
import { Brand } from "@/components/shared/brand";

type Props = {
  children: React.ReactNode;
};

export default async function AuthLayout({ children }: Props) {
  const t = await getTranslations("AuthLayout");

  const benefits = [
    {
      icon: Radar,
      title: t("benefit1Title"),
      body: t("benefit1Body"),
    },
    {
      icon: LockKeyhole,
      title: t("benefit2Title"),
      body: t("benefit2Body"),
    },
    {
      icon: ShieldCheck,
      title: t("benefit3Title"),
      body: t("benefit3Body"),
    },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-[78rem] items-center justify-between gap-4 px-5 sm:px-8">
          <Brand />
          <Suspense
            fallback={
              <div
                aria-hidden="true"
                className="h-8 w-24 animate-pulse rounded-md bg-surface-subtle motion-reduce:animate-none"
              />
            }
          >
            <LocaleSwitcher />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[78rem] flex-1 items-stretch gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_32rem] lg:gap-12 lg:py-12">
        <aside className="hidden flex-col justify-between rounded-lg bg-primary p-8 text-primary-foreground lg:flex xl:p-10">
          <div>
            <p className="label-tech text-primary-muted">{t("eyebrow")}</p>
            <h2 className="mt-4 max-w-[18ch] text-h2 text-primary-foreground">
              {t("title")}
            </h2>

            <ul className="mt-9 flex flex-col gap-5">
              {benefits.map((benefit) => {
                const Icon = benefit.icon;

                return (
                  <li key={benefit.title} className="flex gap-3.5">
                    <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-md bg-primary-foreground/10 text-accent">
                      <Icon aria-hidden="true" className="size-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-primary-foreground">
                        {benefit.title}
                      </p>
                      <p className="mt-1 max-w-[38ch] text-sm leading-relaxed text-primary-muted">
                        {benefit.body}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-primary-foreground/15 pt-6">
            <div>
              <dd className="font-heading text-2xl font-semibold text-primary-foreground">
                {t("statCompaniesValue")}
              </dd>
              <dt className="mt-1 text-xs text-primary-muted">
                {t("statCompanies")}
              </dt>
            </div>
            <div>
              <dd className="font-heading text-2xl font-semibold text-primary-foreground">
                {t("statOffersValue")}
              </dd>
              <dt className="mt-1 text-xs text-primary-muted">
                {t("statOffers")}
              </dt>
            </div>
            <div>
              <dd className="font-heading text-2xl font-semibold text-primary-foreground">
                {t("statMatchesValue")}
              </dd>
              <dt className="mt-1 text-xs text-primary-muted">
                {t("statMatches")}
              </dt>
            </div>
          </dl>
        </aside>

        <div className="mx-auto flex w-full max-w-lg flex-col justify-center lg:mx-0">
          <div className="rounded-lg border border-border bg-surface p-6 shadow-sm sm:p-8">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
