import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import LocaleSwitcher from "@/components/locale-switcher";
import { Brand } from "@/components/shared/brand";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

type Props = {
  children: React.ReactNode;
};

export default async function AuthLayout({ children }: Props) {
  const nav = await getTranslations("Nav");

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <a
        href="#auth-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        {nav("skipToContent")}
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex h-[4.5rem] max-w-[82rem] items-center justify-between gap-4 px-5 sm:px-8">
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

      <main
        id="auth-main"
        className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-5 py-10 sm:px-8 sm:py-14"
      >
        <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-panel sm:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
