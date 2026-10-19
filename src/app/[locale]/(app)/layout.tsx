import { getTranslations } from "next-intl/server";
import LocaleSwitcher from "@/components/locale-switcher";
import SignOutButton from "@/features/account/components/sign-out-button";
import { Link } from "@/i18n/navigation";
import { requireSession } from "@/server/auth/session";

// Área autenticada: depende da sessão (headers/cookies), por isso não é
// pré-renderizável. Optamos por bloquear no servidor (Cache Components).
export const instant = false;

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

export default async function AppLayout({ children, params }: Props) {
  const { locale } = await params;
  const session = await requireSession(locale);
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
        </nav>
        <div className="flex items-center gap-3 text-sm text-neutral-500">
          <span>{session.user.email}</span>
          <LocaleSwitcher />
          <SignOutButton />
        </div>
      </header>
      <main className="py-8">{children}</main>
    </div>
  );
}
