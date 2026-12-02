import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import LocaleSwitcher from "@/components/locale-switcher";
import { AppNav } from "@/components/shared/app-nav";
import { Brand } from "@/components/shared/brand";
import { Skeleton } from "@/components/ui/skeleton";
import SignOutButton from "@/features/account/components/sign-out-button";
import { publicSiteUrl } from "@/lib/seo";
import { requireSession } from "@/server/auth/session";

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

// A área autenticada não deve ser indexada.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// Shell estática; a parte que depende da sessão é transmitida em streaming
// (Partial Prerendering), em vez de tornar toda a rota dinâmica.
export default async function AppLayout({ children, params }: Props) {
  const { locale } = await params;
  const t = await getTranslations("Nav");
  const footer = await getTranslations("Footer");
  const publicBase = publicSiteUrl();
  const privacyHref = `${publicBase}/${locale}/${
    locale === "en" ? "legal/privacy" : "legal/privacidade"
  }`;
  const termsHref = `${publicBase}/${locale}/${
    locale === "en" ? "legal/terms" : "legal/termos"
  }`;
  const helpHref = `${publicBase}/${locale}/help`;

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto max-w-[78rem] px-5 sm:px-8">
          <div className="flex h-16 items-center gap-4">
            <Brand />

            <div className="hidden flex-1 lg:block">
              <Suspense fallback={<NavFallback />}>
                <AppNav />
              </Suspense>
            </div>

            <div className="ml-auto flex items-center gap-3">
              <Suspense
                fallback={<Skeleton className="hidden h-7 w-44 sm:block" />}
              >
                <AppUser locale={locale} />
              </Suspense>
            </div>
          </div>

          <div className="pb-3 lg:hidden">
            <Suspense fallback={<NavFallback />}>
              <AppNav />
            </Suspense>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[78rem] flex-1 px-5 py-8 sm:px-8 sm:py-10">
        {children}
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-[78rem] flex-wrap items-center justify-between gap-4 px-5 py-4 text-xs text-muted-foreground sm:px-8">
          <p>CapCapacity</p>
          <nav aria-label={footer("legal")} className="flex flex-wrap gap-4">
            <a
              href={privacyHref}
              className="transition-colors hover:text-foreground"
            >
              {footer("privacy")}
            </a>
            <a
              href={termsHref}
              className="transition-colors hover:text-foreground"
            >
              {footer("terms")}
            </a>
            <a
              href={helpHref}
              className="transition-colors hover:text-foreground"
            >
              {footer("help")}
            </a>
          </nav>
          <p>{t("clientArea")}</p>
        </div>
      </footer>
    </div>
  );
}

function NavFallback() {
  return (
    <div
      aria-hidden="true"
      className="h-9 w-56 animate-pulse rounded-md bg-surface-subtle motion-reduce:animate-none"
    />
  );
}

async function AppUser({ locale }: { locale: string }) {
  const session = await requireSession(locale);

  return (
    <div className="flex items-center gap-3 text-sm text-muted-foreground">
      <span className="hidden max-w-44 truncate text-xs sm:block">
        {session.user.email}
      </span>
      <div className="hidden sm:block">
        <LocaleSwitcher />
      </div>
      <SignOutButton />
    </div>
  );
}
