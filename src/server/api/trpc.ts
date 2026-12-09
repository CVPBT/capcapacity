import { initTRPC, TRPCError } from "@trpc/server";
import { headers } from "next/headers";
import superjson from "superjson";
import { type Locale, routing } from "@/i18n/routing";
import { auth } from "@/server/auth";
import { getPrisma } from "@/server/db/client";
import { isPlatformAdmin } from "@/server/platform/admin";
import { checkRateLimit } from "@/server/platform/rate-limit";

export type Role = "owner" | "admin" | "member" | "viewer";

const ROLES: Role[] = ["owner", "admin", "member", "viewer"];

type AuthSession = Awaited<ReturnType<typeof auth.api.getSession>>;

export type Context = {
  db: ReturnType<typeof getPrisma>;
  session: AuthSession;
  headers: Headers;
  locale: Locale;
  activeOrganizationId: string | null;
  membership: { id: string; role: string } | null;
};

function resolveLocale(headersList: Headers): Locale {
  const acceptLanguage = headersList.get("accept-language") ?? "";

  for (const part of acceptLanguage.split(",")) {
    const code = part.split(";")[0]?.trim().toLowerCase();
    if (!code) continue;

    const base = code.split("-")[0];
    const match = routing.locales.find((locale) => locale === base);
    if (match) return match;
  }

  return routing.defaultLocale;
}

// Contexto por pedido: sessão, organização ativa e papel do utilizador.
export async function createTRPCContext(opts?: {
  headers?: Headers;
}): Promise<Context> {
  const headersList = opts?.headers ?? (await headers());
  const db = getPrisma();
  const session = await auth.api.getSession({ headers: headersList });
  const activeOrganizationId = session?.session.activeOrganizationId ?? null;

  let membership: Context["membership"] = null;

  if (session?.user && activeOrganizationId) {
    membership = await db.member.findFirst({
      where: { userId: session.user.id, organizationId: activeOrganizationId },
      select: { id: true, role: true },
    });
  }

  return {
    db,
    session,
    headers: headersList,
    locale: resolveLocale(headersList),
    activeOrganizationId,
    membership,
  };
}

const t = initTRPC.context<Context>().create({ transformer: superjson });

export const router = t.router;
export const publicProcedure = t.procedure;

// Exige sessão válida.
const enforceAuth = t.middleware(({ ctx, next }) => {
  if (!ctx.session?.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }

  return next({ ctx: { session: ctx.session } });
});

// Limite de escrita por utilizador (em memória; ver D25).
const writeRateLimit = t.middleware(({ ctx, type, next }) => {
  if (type === "mutation" && ctx.session?.user) {
    const { ok } = checkRateLimit(`write:${ctx.session.user.id}`, 60, 60_000);

    if (!ok) {
      throw new TRPCError({
        code: "TOO_MANY_REQUESTS",
        message: "Demasiados pedidos. Tente novamente dentro de instantes.",
      });
    }
  }

  return next();
});

// Exige sessão + organização ativa com associação válida.
const enforceOrganization = t.middleware(({ ctx, next }) => {
  if (!ctx.session?.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }

  if (!ctx.activeOrganizationId || !ctx.membership) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Sem organização ativa.",
    });
  }

  return next({
    ctx: {
      session: ctx.session,
      activeOrganizationId: ctx.activeOrganizationId,
      membership: ctx.membership,
    },
  });
});

// Exige sessão + email na allowlist `ADMIN_EMAILS` (falha fechada).
const enforcePlatformAdmin = t.middleware(({ ctx, next }) => {
  if (!ctx.session?.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }

  if (!isPlatformAdmin(ctx.session.user.email)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "ADMIN_FORBIDDEN",
    });
  }

  return next({ ctx: { session: ctx.session } });
});

export const protectedProcedure = t.procedure
  .use(enforceAuth)
  .use(writeRateLimit);
export const organizationProcedure = t.procedure
  .use(enforceOrganization)
  .use(writeRateLimit);
export const platformAdminProcedure = t.procedure
  .use(enforcePlatformAdmin)
  .use(writeRateLimit);

// Verifica o papel para uma ação (ex.: só `owner`/`admin` editam o perfil).
export function assertRole(role: string, allowed: Role[]): void {
  if (!ROLES.includes(role as Role) || !allowed.includes(role as Role)) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
}
