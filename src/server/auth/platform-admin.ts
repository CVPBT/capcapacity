import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { isPlatformAdmin } from "@/server/platform/admin";
import { requireSession } from "./session";

// Guard das páginas `/admin`: sessão + allowlist, sempre no servidor.
// `cache` evita repetir a leitura da sessão entre layout e página no mesmo
// pedido. Fora da allowlist devolve 404 (não revela a existência da área).
export const requirePlatformAdmin = cache(async (locale: string) => {
  const session = await requireSession(locale);

  if (!isPlatformAdmin(session.user.email)) {
    notFound();
  }

  return session;
});
