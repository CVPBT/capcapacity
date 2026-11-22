import { useLocale, useTranslations } from "next-intl";
import { Brand } from "@/components/shared/brand";
import { Link } from "@/i18n/navigation";

function SiteFooter() {
  const t = useTranslations("Footer");
  const nav = useTranslations("Nav");
  const locale = useLocale();
  const privacyHref = locale === "en" ? "/legal/privacy" : "/legal/privacidade";
  const termsHref = locale === "en" ? "/legal/terms" : "/legal/termos";

  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto grid max-w-[78rem] gap-10 px-5 py-12 sm:px-8 md:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="flex max-w-sm flex-col gap-3">
          <Brand />
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("tagline")}
          </p>
        </div>

        <nav aria-label={t("market")} className="flex flex-col gap-3">
          <p className="label-tech">{t("market")}</p>
          <Link
            href="/offers"
            className="w-fit text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            {nav("offers")}
          </Link>
          <Link
            href="/needs"
            className="w-fit text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            {nav("needs")}
          </Link>
        </nav>

        <nav aria-label={t("account")} className="flex flex-col gap-3">
          <p className="label-tech">{t("account")}</p>
          <Link
            href="/sign-in"
            className="w-fit text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            {nav("signIn")}
          </Link>
          <Link
            href="/sign-up"
            className="w-fit text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            {nav("signUp")}
          </Link>
        </nav>

        <nav aria-label={t("legal")} className="flex flex-col gap-3">
          <p className="label-tech">{t("legal")}</p>
          <Link
            href={privacyHref}
            className="w-fit text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("privacy")}
          </Link>
          <Link
            href={termsHref}
            className="w-fit text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("terms")}
          </Link>
          <Link
            href="/help"
            className="w-fit text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("help")}
          </Link>
        </nav>
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex max-w-[78rem] flex-col gap-1 px-5 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© CapCapacity. {t("rights")}</p>
          <p>{t("builtFor")}</p>
        </div>
      </div>
    </footer>
  );
}

export { SiteFooter };
