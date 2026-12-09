import "server-only";
import { redirect } from "next/navigation";
import { routing } from "@/i18n/routing";
import { safeNextPath } from "@/lib/safe-next";
import { getSession } from "./session";

// Rotas de autenticação: um utilizador já autenticado nunca deve aterrar
// nelas, mesmo que `next` as peça.
const AUTH_ROUTES = new Set([
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/reset-password",
]);

function pathnameOf(value: string): string {
  return value.split(/[?#]/, 1)[0] ?? "";
}

// Remove um prefixo de locale conhecido para comparar com AUTH_ROUTES.
function withoutLocale(pathname: string): string {
  for (const locale of routing.locales) {
    if (pathname === `/${locale}`) return "/";
    if (pathname.startsWith(`/${locale}/`)) {
      return pathname.slice(locale.length + 1);
    }
  }

  return pathname;
}

function isAuthRoute(path: string): boolean {
  const pathname = pathnameOf(path);
  const normalized =
    pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  return AUTH_ROUTES.has(withoutLocale(normalized));
}

// Localiza `next` (vindo do proxy sem locale) sem duplicar um prefixo que já
// exista.
function localizedPath(locale: string, path: string): string {
  const pathname = pathnameOf(path);
  const suffix = path.slice(pathname.length);

  if (pathname === "/") {
    return `/${locale}${suffix}`;
  }

  for (const candidate of routing.locales) {
    if (pathname === `/${candidate}` || pathname.startsWith(`/${candidate}/`)) {
      return path;
    }
  }

  return `/${locale}${path}`;
}

/**
 * Redireciona quem já tem sessão para fora das páginas de autenticação.
 *
 * Com um `next` interno seguro (ex.: convite) segue esse destino; caso
 * contrário delega a decisão em `/post-login` (admin, empresa ou
 * onboarding). Sem sessão não faz nada.
 */
export async function redirectIfAuthenticated(
  locale: string,
  next?: string | string[] | null,
): Promise<void> {
  const session = await getSession();

  if (!session) {
    return;
  }

  const safeNext = safeNextPath(next);

  if (safeNext && !isAuthRoute(safeNext)) {
    redirect(localizedPath(locale, safeNext));
  }

  redirect(`/${locale}/post-login`);
}
