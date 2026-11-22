import { Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import LocaleSwitcher from "@/components/locale-switcher";
import { Brand } from "@/components/shared/brand";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

function SiteHeader() {
  const t = useTranslations("Nav");

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex h-16 max-w-[78rem] items-center justify-between gap-6 px-5 sm:px-8">
        <Brand />

        <nav
          aria-label={t("mainNav")}
          className="hidden items-center gap-1 lg:flex"
        >
          <Link
            href="/market"
            className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground"
          >
            {t("market")}
          </Link>
          <Link
            href="/market?tab=offers"
            className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground"
          >
            {t("offers")}
          </Link>
          <Link
            href="/market?tab=needs"
            className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground"
          >
            {t("needs")}
          </Link>
          <Link
            href="/#how-it-works"
            className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground"
          >
            {t("howItWorks")}
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <div className="hidden sm:block">
            <Suspense fallback={<LocaleSwitcherFallback />}>
              <LocaleSwitcher />
            </Suspense>
          </div>
          <Link
            href="/sign-in"
            className="hidden rounded-md px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle sm:inline-flex"
          >
            {t("signIn")}
          </Link>
          <span className="hidden sm:block">
            <Link href="/sign-up" className={buttonVariants({ size: "sm" })}>
              {t("signUp")}
            </Link>
          </span>

          <details className="relative lg:hidden">
            <summary
              className={buttonVariants({
                variant: "outline",
                size: "icon",
                className:
                  "cursor-pointer list-none [&::-webkit-details-marker]:hidden",
              })}
            >
              <Menu aria-hidden="true" className="size-4" strokeWidth={1.75} />
              <span className="sr-only">{t("menu")}</span>
            </summary>

            <div className="absolute top-[calc(100%+0.75rem)] right-0 z-40 w-64 rounded-lg border border-border bg-surface p-2 shadow-md">
              <nav aria-label={t("mainNav")} className="flex flex-col">
                <Link
                  href="/market"
                  className="rounded-md px-3 py-2 text-sm font-medium hover:bg-surface-subtle"
                >
                  {t("market")}
                </Link>
                <Link
                  href="/market?tab=offers"
                  className="rounded-md px-3 py-2 text-sm font-medium hover:bg-surface-subtle"
                >
                  {t("offers")}
                </Link>
                <Link
                  href="/market?tab=needs"
                  className="rounded-md px-3 py-2 text-sm font-medium hover:bg-surface-subtle"
                >
                  {t("needs")}
                </Link>
                <Link
                  href="/#how-it-works"
                  className="rounded-md px-3 py-2 text-sm font-medium hover:bg-surface-subtle"
                >
                  {t("howItWorks")}
                </Link>
              </nav>

              <div className="my-2 h-px bg-border" />

              <div className="flex items-center justify-between gap-3 px-3 py-1.5">
                <span className="text-sm text-muted-foreground">
                  {t("language")}
                </span>
                <Suspense fallback={<LocaleSwitcherFallback />}>
                  <LocaleSwitcher />
                </Suspense>
              </div>

              <div className="mt-2 flex flex-col gap-1.5 px-1 pb-1">
                <Link
                  href="/sign-in"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  {t("signIn")}
                </Link>
                <Link
                  href="/sign-up"
                  className={buttonVariants({ size: "sm" })}
                >
                  {t("signUp")}
                </Link>
              </div>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}

function LocaleSwitcherFallback() {
  return (
    <div
      aria-hidden="true"
      className="h-8 w-24 animate-pulse rounded-md bg-surface-subtle motion-reduce:animate-none"
    />
  );
}

export { SiteHeader };
