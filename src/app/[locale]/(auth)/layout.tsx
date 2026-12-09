import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import LocaleSwitcher from "@/components/locale-switcher";
import { Brand } from "@/components/shared/brand";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// As páginas de auth leem a sessão para redirecionar quem já está
// autenticado; a rota é bloqueante para não haver flash antes do redirect.
export const instant = false;

type Props = {
  children: React.ReactNode;
};

export default async function AuthLayout({ children }: Props) {
  const [nav, home] = await Promise.all([
    getTranslations("Nav"),
    getTranslations("HomePage"),
  ]);

  return (
    <div className="flex min-h-dvh bg-background">
      <a
        href="#auth-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        {nav("skipToContent")}
      </a>
      <aside className="relative hidden overflow-hidden bg-footer text-footer-foreground lg:flex lg:w-[46%] lg:flex-col lg:justify-between lg:p-10 xl:p-14">
        <Image
          src="/images/cnc-machining.webp"
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 46vw, 0px"
          className="object-cover opacity-40"
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(7,24,45,0.72)_0%,rgba(7,24,45,0.9)_55%,rgba(7,24,45,0.98)_100%)]" />
        <div aria-hidden="true" className="blueprint-grid absolute inset-0" />

        <div className="relative z-10">
          <Brand inverse />
        </div>

        <div className="relative z-10 max-w-[32rem]">
          <p className="label-tech text-accent">{home("eyebrow")}</p>
          <p className="mt-4 font-heading text-[clamp(2.25rem,3.4vw,3.5rem)] leading-[1.02] font-semibold text-balance text-footer-foreground">
            {home("title")}
          </p>
          <p className="mt-4 max-w-[38ch] text-sm leading-relaxed text-footer-muted">
            {home("subtitle")}
          </p>
        </div>

        <p className="relative z-10 text-xs text-footer-muted">© CapCapacity</p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-border px-5 sm:px-8 lg:justify-end lg:border-transparent lg:px-10">
          <div className="lg:hidden">
            <Brand />
          </div>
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
        </header>

        <main
          id="auth-main"
          className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8 lg:px-10"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-panel sm:p-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
