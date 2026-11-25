import { LockKeyhole, Radar, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import LocaleSwitcher from "@/components/locale-switcher";
import { Brand } from "@/components/shared/brand";

type Props = {
  children: React.ReactNode;
};

export default async function AuthLayout({ children }: Props) {
  const t = await getTranslations("AuthLayout");
  const image = await getTranslations("HomePage");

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
      <header className="border-b border-border">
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

      <main className="mx-auto grid w-full max-w-[78rem] flex-1 items-stretch gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_27rem] lg:gap-14 lg:py-12">
        <aside className="hidden flex-col overflow-hidden rounded-lg border border-border bg-primary lg:flex">
          <div className="flex flex-1 flex-col gap-8 p-8 xl:p-10">
            <div className="flex flex-col gap-5">
              <p className="label-tech text-primary-muted">{t("eyebrow")}</p>
              <p className="max-w-[20ch] font-heading text-[clamp(2rem,3.2vw,2.75rem)] leading-[1.02] font-semibold tracking-[-0.03em] text-balance text-primary-foreground">
                {t("title")}
              </p>
              <span aria-hidden="true" className="h-0.5 w-12 bg-accent" />
            </div>

            <ul className="flex flex-col divide-y divide-primary-foreground/15 border-y border-primary-foreground/15">
              {benefits.map((benefit, index) => {
                const Icon = benefit.icon;

                return (
                  <li key={benefit.title} className="flex gap-4 py-4">
                    <span
                      aria-hidden="true"
                      className="pt-0.5 font-heading text-sm font-semibold text-primary-muted tabular-nums"
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 text-sm font-semibold text-primary-foreground">
                        <Icon
                          aria-hidden="true"
                          className="size-4 shrink-0 text-primary-foreground"
                        />
                        {benefit.title}
                      </p>
                      <p className="mt-1 max-w-[42ch] text-sm leading-relaxed text-primary-muted">
                        {benefit.body}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <figure className="border-t border-primary-foreground/15">
            <Image
              src="/images/cnc-machining.webp"
              alt={image("imageAlt")}
              width={1600}
              height={817}
              sizes="(min-width: 1024px) 55vw, 100vw"
              loading="eager"
              className="h-44 w-full object-cover xl:h-52"
            />
            <figcaption className="border-t border-primary-foreground/15 px-8 py-3 text-[0.6875rem] leading-relaxed text-primary-muted xl:px-10">
              {image("imageCaption")}
            </figcaption>
          </figure>
        </aside>

        <div className="mx-auto flex w-full max-w-lg flex-col justify-center gap-5 lg:mx-0 lg:max-w-none">
          <div className="flex items-center gap-3 lg:hidden">
            <span aria-hidden="true" className="h-px w-8 bg-accent" />
            <p className="label-tech">{t("eyebrow")}</p>
          </div>

          <div className="rounded-lg border border-border bg-surface p-6 shadow-sm sm:p-8">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
