import { UserRound } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import LocaleSwitcher from "@/components/locale-switcher";
import { Brand } from "@/components/shared/brand";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import SignOutButton from "@/features/account/components/sign-out-button";
import { AdminNav } from "@/features/admin/components/admin-nav";
import { Link } from "@/i18n/navigation";
import { requirePlatformAdmin } from "@/server/auth/platform-admin";

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// A área administrativa depende da sessão/allowlist antes de renderizar
// qualquer conteúdo. Optamos por uma rota bloqueante (em vez de um shell
// estático) para que o 404 de autorização seja devolvido com o status correto.
export const instant = false;

// Guard autoritativo da área administrativa: sessão + allowlist no servidor.
// Utilizadores autenticados fora da allowlist recebem 404 para não revelar a
// existência da área. As procedures voltam a validar a mesma allowlist.
//
// A consola tem um shell próprio, fora do route group `(app)`, para não herdar
// a navegação nem o rodapé da aplicação das empresas.
export default async function AdminLayout({ children, params }: Props) {
  const { locale } = await params;
  await requirePlatformAdmin(locale);
  const [admin, nav] = await Promise.all([
    getTranslations("Admin"),
    getTranslations("Nav"),
  ]);

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-md">
        <div className="mx-auto max-w-[78rem] px-5 sm:px-8">
          <div className="flex min-h-[4.5rem] flex-wrap items-center gap-x-3 gap-y-1 py-2 sm:h-[4.5rem] sm:flex-nowrap sm:py-0">
            <div className="flex min-w-0 items-center gap-2.5">
              <Brand href="/admin" />
              <Badge variant="accent">Admin</Badge>
            </div>

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <LocaleSwitcher />
              <Link
                href="/account"
                aria-label={nav("account")}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <UserRound
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={1.75}
                />
                <span className="hidden sm:inline">{nav("account")}</span>
              </Link>
              <SignOutButton />
            </div>
          </div>

          <div className="-mb-px">
            <AdminNav />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[78rem] flex-1 px-5 py-8 pb-16 sm:px-8 sm:py-10 sm:pb-20">
        <PageHeader eyebrow={admin("eyebrow")} title={admin("title")} />
        <div className="mt-8">{children}</div>
      </main>
    </div>
  );
}
