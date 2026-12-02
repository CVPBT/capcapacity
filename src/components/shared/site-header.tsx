import { Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import LocaleSwitcher from "@/components/locale-switcher";
import { Brand } from "@/components/shared/brand";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getSession } from "@/server/auth/session";

const navLink =
  "relative py-2 text-[0.9375rem] font-medium text-muted-foreground transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:content-[''] hover:text-foreground hover:after:scale-x-100 focus-visible:text-foreground focus-visible:after:scale-x-100";

const quietAction =
  "rounded-md px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle";

const menuLink =
  "flex items-center rounded-md px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle";

function SiteHeader() {
  const t = useTranslations("Nav");

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface">
      <div className="mx-auto flex h-[4.5rem] max-w-[78rem] items-center justify-between gap-6 px-5 sm:px-8">
        <Brand />

        <nav
          aria-label={t("mainNav")}
          className="hidden items-center gap-7 lg:flex"
        >
          <Link href="/#how-it-works" className={navLink}>
            {t("howItWorks")}
          </Link>
          <Link href="/help" className={navLink}>
            {t("help")}
          </Link>
        </nav>

        <Suspense fallback={<HeaderActionsFallback />}>
          <HeaderActions />
        </Suspense>
      </div>
    </header>
  );
}

async function HeaderActions() {
  const [t, session] = await Promise.all([
    getTranslations("Nav"),
    getSession(),
  ]);
  const authenticated = Boolean(session?.user);

  return (
    <div className="flex items-center gap-2">
      {authenticated ? (
        <Link href="/market" className={`hidden lg:inline-flex ${navLink}`}>
          {t("market")}
        </Link>
      ) : null}

      <div className="hidden sm:block">
        <Suspense fallback={<LocaleSwitcherFallback />}>
          <LocaleSwitcher />
        </Suspense>
      </div>

      {authenticated ? (
        <>
          <Link
            href="/account"
            className={`hidden xl:inline-flex ${quietAction}`}
          >
            {t("account")}
          </Link>
          <Link
            href="/company"
            className={`hidden xl:inline-flex ${quietAction}`}
          >
            {t("organization")}
          </Link>
          <Link
            href="/matches"
            className={`hidden sm:inline-flex ${quietAction}`}
          >
            {t("matches")}
          </Link>
          <span className="hidden sm:block">
            <Link
              href="/company/publish"
              className={buttonVariants({ size: "sm" })}
            >
              {t("publish")}
            </Link>
          </span>
        </>
      ) : (
        <>
          <Link
            href="/sign-in"
            className={`hidden sm:inline-flex ${quietAction}`}
          >
            {t("signIn")}
          </Link>
          <span className="hidden sm:block">
            <Link href="/sign-up" className={buttonVariants({ size: "sm" })}>
              {t("signUp")}
            </Link>
          </span>
        </>
      )}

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

        <div className="absolute top-[calc(100%+0.5rem)] right-0 z-40 w-[min(19rem,calc(100vw-2.5rem))] rounded-lg border border-border bg-surface p-2 shadow-md">
          <nav aria-label={t("mainNav")} className="flex flex-col">
            {authenticated ? (
              <Link href="/market" className={menuLink}>
                {t("market")}
              </Link>
            ) : null}
            <Link href="/#how-it-works" className={menuLink}>
              {t("howItWorks")}
            </Link>
            <Link href="/help" className={menuLink}>
              {t("help")}
            </Link>
            {authenticated ? (
              <>
                <Link href="/matches" className={menuLink}>
                  {t("matches")}
                </Link>
                <Link href="/account" className={menuLink}>
                  {t("account")}
                </Link>
                <Link href="/company" className={menuLink}>
                  {t("organization")}
                </Link>
              </>
            ) : null}
          </nav>

          <div className="my-2 h-px bg-border" />

          <div className="flex items-center justify-between gap-3 px-3 py-1">
            <span className="text-sm text-muted-foreground">
              {t("language")}
            </span>
            <Suspense fallback={<LocaleSwitcherFallback />}>
              <LocaleSwitcher />
            </Suspense>
          </div>

          <div className="mt-2 flex flex-col gap-1.5 px-1 pb-1">
            {authenticated ? (
              <Link
                href="/company/publish"
                className={buttonVariants({ className: "w-full" })}
              >
                {t("publish")}
              </Link>
            ) : (
              <>
                <Link
                  href="/sign-in"
                  className={buttonVariants({
                    variant: "outline",
                    className: "w-full",
                  })}
                >
                  {t("signIn")}
                </Link>
                <Link
                  href="/sign-up"
                  className={buttonVariants({ className: "w-full" })}
                >
                  {t("signUp")}
                </Link>
              </>
            )}
          </div>
        </div>
      </details>
    </div>
  );
}

function HeaderActionsFallback() {
  return (
    <div aria-hidden="true" className="flex items-center gap-2">
      <div className="hidden h-8 w-24 animate-pulse rounded-md bg-surface-subtle motion-reduce:animate-none sm:block" />
      <div className="hidden h-8 w-20 animate-pulse rounded-md bg-surface-subtle motion-reduce:animate-none sm:block" />
      <div className="h-8 w-8 animate-pulse rounded-md bg-surface-subtle motion-reduce:animate-none lg:hidden" />
    </div>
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
