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
      <header className="flex flex-col gap-4 border-b border-border pb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="h-px w-8 bg-accent" />
              <p className="label-tech text-accent-strong">{t("eyebrow")}</p>
            </div>
            <h1 className="max-w-[22ch] text-h1 text-balance">{t("title")}</h1>
          </div>
          <p className="max-w-full rounded-md border border-border bg-surface px-3 py-2 text-xs break-all text-muted-foreground">
            {t("signedInAs")}{" "}
            <span className="font-medium text-foreground">
              {session.user.email}
            </span>
          </p>
        </div>
        <p className="max-w-[70ch] text-sm leading-relaxed text-muted-foreground">
          {t("subtitle")}
        </p>
      </header>

      <AdminNav />

      {children}
    </div>
  );
}
