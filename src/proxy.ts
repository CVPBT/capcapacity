import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

const intlMiddleware = createMiddleware(routing);

// Segmentos protegidos (sem o prefixo de locale), do route group `(app)`.
// `market`, `offers`, `needs` e `companies` são públicos (D30); as
// correspondências vivem em `/matches` e exigem sessão.
const PROTECTED_SEGMENTS = [
  "app",
  "account",
  "onboarding",
  "team",
  "company",
  "accept-invitation",
  "admin",
  "matches",
];

function getLocaleFromPathname(pathname: string): string | null {
  for (const locale of routing.locales) {
    if (pathname === `/${locale}` || pathname.startsWith(`/${locale}/`)) {
      return locale;
    }
  }
  return null;
}

function getSegmentAfterLocale(pathname: string, locale: string): string {
  return pathname.replace(`/${locale}`, "") || "/";
}

// Next.js 16: a antiga `middleware` passou a chamar-se `proxy`.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const locale = getLocaleFromPathname(pathname);

  if (locale) {
    const segment = getSegmentAfterLocale(pathname, locale);

    // O antigo separador “Para ti” do mercado foi substituído pela área
    // autenticada de correspondências. Redirecionar no proxy garante um 307
    // real antes de a página começar a transmitir.
    if (
      segment === "/market" &&
      request.nextUrl.searchParams.get("tab") === "forYou"
    ) {
      const target = getSessionCookie(request)
        ? `/${locale}/matches`
        : `/${locale}/sign-in?next=${encodeURIComponent("/matches")}`;

      return NextResponse.redirect(new URL(target, request.url));
    }

    const isProtected = PROTECTED_SEGMENTS.some(
      (item) => segment === `/${item}` || segment.startsWith(`/${item}/`),
    );

    // Gate otimista: redireciona se não existir cookie de sessão.
    // (A validação da sessão é sempre feita no servidor, nas páginas/ações.)
    if (isProtected && !getSessionCookie(request)) {
      const signInUrl = new URL(`/${locale}/sign-in`, request.url);
      // Preserva o destino (incluindo query string) para convites e links
      // profundos. O `next` fica sem o prefixo de locale: o router do
      // next-intl volta a adicioná-lo após o login.
      signInUrl.searchParams.set("next", `${segment}${request.nextUrl.search}`);

      return NextResponse.redirect(signInUrl);
    }
  }

  return intlMiddleware(request);
}

export const config = {
  matcher: "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
};
