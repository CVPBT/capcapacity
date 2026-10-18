import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

// Next.js 16: a antiga `middleware` passou a chamar-se `proxy`.
export default createMiddleware(routing);

export const config = {
  // Corresponder a todos os caminhos exceto:
  // - rotas de API (`/api`), tRPC (`/trpc`), internas (`/_next`, `/_vercel`)
  // - ficheiros com extensão (ex.: `favicon.ico`)
  matcher: "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
};
