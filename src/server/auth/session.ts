import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./index";

// Sessão atual (RSC, Server Actions e route handlers).
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

// Exige sessão; redireciona para o login mantendo o locale.
export async function requireSession(locale: string) {
  const session = await getSession();

  if (!session) {
    redirect(`/${locale}/sign-in`);
  }

  return session;
}
