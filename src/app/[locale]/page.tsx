import { useTranslations } from "next-intl";
import LocaleSwitcher from "@/components/locale-switcher";
import { Link } from "@/i18n/navigation";

export default function HomePage() {
  const t = useTranslations("HomePage");

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 px-6">
      <header className="flex items-center justify-between">
        <span className="text-sm font-medium text-neutral-500">
          CapCapacity
        </span>
        <LocaleSwitcher />
      </header>
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="text-neutral-600">{t("subtitle")}</p>
      <nav className="flex flex-wrap gap-4 text-sm">
        <Link href="/offers" className="underline">
          {t("browseOffers")}
        </Link>
        <Link href="/needs" className="underline">
          {t("browseNeeds")}
        </Link>
        <Link href="/sign-in" className="underline">
          {t("signIn")}
        </Link>
        <Link href="/sign-up" className="underline">
          {t("signUp")}
        </Link>
      </nav>
    </main>
  );
}
