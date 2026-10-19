import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import LocaleSwitcher from "@/components/locale-switcher";
import SignOutButton from "@/features/account/components/sign-out-button";
import { Link } from "@/i18n/navigation";
import { requireSession } from "@/server/auth/session";

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

// Shell estática; a parte que depende da sessão é transmitida em streaming
// (Partial Prerendering), em vez de tornar toda a rota dinâmica.
export default async function AppLayout({ children, params }: Props) {
  const { locale } = await params;
  const t = await getTranslations("Nav");

  return (
    <div className="mx-auto max-w-3xl px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/conta" className="hover:underline">
            {t("account")}
          </Link>
          <Link href="/onboarding" className="hover:underline">
            {t("organization")}
          </Link>
          <Link href="/equipa" className="hover:underline">
            {t("team")}
          </Link>
          <Link href="/app/ofertas" className="hover:underline">
            {t("offers")}
          </Link>
          <Link href="/app/necessidades" className="hover:underline">
            {t("needs")}
          </Link>
        </nav>

        <Suspense
          fallback={
            <div className="h-8 w-56 animate-pulse rounded-md bg-neutral-100" />
          }
        >
          <AppUser locale={locale} />
        </Suspense>
      </header>

      <main className="py-8">{children}</main>
    </div>
  );
}

async function AppUser({ locale }: { locale: string }) {
  const session = await requireSession(locale);

  return (
    <div className="flex items-center gap-3 text-sm text-neutral-500">
      <span>{session.user.email}</span>
      <LocaleSwitcher />
      <SignOutButton />
    </div>
  );
}
