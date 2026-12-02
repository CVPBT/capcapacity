import { useLocale, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Brand } from "@/components/shared/brand";
import { Link } from "@/i18n/navigation";
import { getSession } from "@/server/auth/session";

const footerLink =
  "inline-flex min-h-6 w-fit items-center rounded-sm text-sm text-footer-muted transition-colors hover:text-footer-foreground";

function SiteFooter() {
  const t = useTranslations("Footer");
  const nav = useTranslations("Nav");
  const locale = useLocale();
  const privacyHref = locale === "en" ? "/legal/privacy" : "/legal/privacidade";
  const termsHref = locale === "en" ? "/legal/terms" : "/legal/termos";

  return (
    <footer className="on-inverse border-t-2 border-primary bg-footer text-footer-foreground">
      <div className="mx-auto grid max-w-[78rem] gap-10 px-5 py-14 sm:px-8 md:grid-cols-2 md:gap-12 lg:grid-cols-[1.7fr_1fr_1fr_1fr]">
        <div className="flex max-w-sm flex-col gap-3">
          <Brand inverse />
          <p className="text-sm leading-relaxed text-footer-muted">
            {t("tagline")}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 md:col-span-1 lg:contents">
          <nav aria-label={t("platform")} className="flex flex-col gap-2.5">
            <h2 className="font-sans text-[0.8125rem] font-semibold tracking-normal text-footer-foreground">
              {t("platform")}
            </h2>
            <Link href="/#how-it-works" className={footerLink}>
              {nav("howItWorks")}
            </Link>
            <Link href="/help" className={footerLink}>
              {t("help")}
            </Link>
          </nav>

          <nav aria-label={t("account")} className="flex flex-col gap-2.5">
            <h2 className="font-sans text-[0.8125rem] font-semibold tracking-normal text-footer-foreground">
              {t("account")}
            </h2>
            <Suspense fallback={<FooterAccountLinksFallback />}>
              <FooterAccountLinks />
            </Suspense>
          </nav>

          <nav aria-label={t("legal")} className="flex flex-col gap-2.5">
            <h2 className="font-sans text-[0.8125rem] font-semibold tracking-normal text-footer-foreground">
              {t("legal")}
            </h2>
            <Link href={privacyHref} className={footerLink}>
              {t("privacy")}
            </Link>
            <Link href={termsHref} className={footerLink}>
              {t("terms")}
            </Link>
          </nav>
        </div>
      </div>

      <div className="border-t border-footer-border">
        <div className="mx-auto flex max-w-[78rem] flex-col gap-1 px-5 py-5 text-xs text-footer-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© CapCapacity. {t("rights")}</p>
          <p>{t("builtFor")}</p>
        </div>
      </div>
    </footer>
  );
}

async function FooterAccountLinks() {
  const [nav, session] = await Promise.all([
    getTranslations("Nav"),
    getSession(),
  ]);

  return session?.user ? (
    <>
      <Link href="/market" className={footerLink}>
        {nav("market")}
      </Link>
      <Link href="/company" className={footerLink}>
        {nav("organization")}
      </Link>
      <Link href="/company/publish" className={footerLink}>
        {nav("publish")}
      </Link>
    </>
  ) : (
    <>
      <Link href="/sign-in" className={footerLink}>
        {nav("signIn")}
      </Link>
      <Link href="/sign-up" className={footerLink}>
        {nav("signUp")}
      </Link>
    </>
  );
}

function FooterAccountLinksFallback() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2.5">
      <span className="h-6 w-20 animate-pulse rounded-sm bg-footer-border motion-reduce:animate-none" />
      <span className="h-6 w-24 animate-pulse rounded-sm bg-footer-border motion-reduce:animate-none" />
    </div>
  );
}

export { SiteFooter };
