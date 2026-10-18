import { useTranslations } from "next-intl";
import LocaleSwitcher from "@/components/locale-switcher";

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
    </main>
  );
}
