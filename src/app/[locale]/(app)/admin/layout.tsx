import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminNav } from "@/features/admin/components/admin-nav";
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
export default async function AdminLayout({ children, params }: Props) {
  const { locale } = await params;
  const session = await requirePlatformAdmin(locale);
  const t = await getTranslations("Admin");

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex max-w-[65ch] flex-col gap-1">
          <p className="label-tech">{t("eyebrow")}</p>
          <h1 className="text-h2">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("signedInAs")}{" "}
          <span className="font-medium text-foreground">
            {session.user.email}
          </span>
        </p>
      </header>

      <AdminNav />

      {children}
    </div>
  );
}
