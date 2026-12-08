import { UserRound } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import LocaleSwitcher from "@/components/locale-switcher";
import { AppNav } from "@/components/shared/app-nav";
import { Brand } from "@/components/shared/brand";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { publicSiteUrl } from "@/lib/seo";
import { requireSession } from "@/server/auth/session";
import { isPlatformAdmin } from "@/server/platform/admin";

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

// A área autenticada não deve ser indexada.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// A área autenticada exige sessão antes de renderizar. A rota é bloqueante
// para que o redirect para o login aconteça antes de qualquer conteúdo.
export const instant = false;

export default async function AppLayout({ children, params }: Props) {
  const { locale } = await params;
  const session = await requireSession(locale);
  const isAdmin = isPlatformAdmin(session.user.email);

  const [footer, nav] = await Promise.all([
    getTranslations("Footer"),
    getTranslations("Nav"),
  ]);
  const publicBase = publicSiteUrl();
  const privacyHref = `${publicBase}/${locale}/${
    locale === "en" ? "legal/privacy" : "legal/privacidade"
  }`;
  const termsHref = `${publicBase}/${locale}/${
    locale === "en" ? "legal/terms" : "legal/termos"
  }`;

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-md">
        <div className="mx-auto max-w-[78rem] px-5 sm:px-8">
          <div className="flex h-[4.5rem] items-center gap-4 lg:grid lg:grid-cols-[1fr_auto_1fr]">
            <Brand className="lg:justify-self-start" />

            <div className="hidden lg:block">
              <Suspense fallback={<NavFallback />}>
                <AppNav isAdmin={isAdmin} />
              </Suspense>
            </div>

            <div className="ml-auto flex items-center gap-2 lg:ml-0 lg:justify-self-end">
              <LocaleSwitcher />
              <Link
                href="/account"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <UserRound
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={1.75}
                />
                {nav("account")}
              </Link>
            </div>
          </div>

          <div className="pb-3 lg:hidden">
            <Suspense fallback={<NavFallback />}>
              <AppNav isAdmin={isAdmin} />
            </Suspense>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[78rem] flex-1 px-5 py-8 pb-16 sm:px-8 sm:py-10 sm:pb-20">
        {children}
      </main>

      <footer className="border-t-2 border-primary bg-footer text-footer-foreground">
        <div className="mx-auto max-w-[78rem] px-5 py-10 sm:px-8">
          <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
            <div className="max-w-sm space-y-3">
              <Brand inverse />
              <p className="text-sm leading-relaxed text-footer-muted">
                {footer("tagline")}
              </p>
            </div>

            <nav
              aria-label={footer("legal")}
              className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-footer-muted"
            >
              <a
                href={privacyHref}
                className="transition-colors hover:text-footer-foreground"
              >
                {footer("privacy")}
              </a>
              <a
                href={termsHref}
                className="transition-colors hover:text-footer-foreground"
              >
                {footer("terms")}
              </a>
            </nav>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-footer-border pt-5 text-xs text-footer-muted">
            <p>© CapCapacity. {footer("rights")}</p>
            <p>{footer("builtFor")}</p>
          </div>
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
