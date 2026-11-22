// Identidade de administrador da plataforma (D34).
//
// Este módulo é usado apenas no servidor (tRPC, layouts, serviços). A lista
// vive em `ADMIN_EMAILS`, separada por vírgulas, e falha fechada: sem a
// variável — ou com uma lista vazia — não existe nenhum administrador.
// Não importar em Client Components.

export function normalizeAdminEmail(
  email: string | null | undefined,
): string | null {
  if (!email) return null;

  const normalized = email.trim().toLowerCase();

  return normalized.length > 0 ? normalized : null;
}

// Normaliza e valida a allowlist. Entradas sem `@` são ignoradas para que um
// erro de configuração não transforme um valor arbitrário em administrador.
export function parseAdminEmails(
  raw: string | null | undefined,
): ReadonlySet<string> {
  const emails = new Set<string>();

  if (!raw) return emails;

  for (const part of raw.split(",")) {
    const email = normalizeAdminEmail(part);

    if (email?.includes("@")) {
      emails.add(email);
    }
  }

  return emails;
}

export function isPlatformAdmin(
  email: string | null | undefined,
  raw: string | null | undefined = process.env.ADMIN_EMAILS,
): boolean {
  const normalized = normalizeAdminEmail(email);

  if (!normalized) return false;

  return parseAdminEmails(raw).has(normalized);
}

export function getPlatformAdminEmails(): string[] {
  return [...parseAdminEmails(process.env.ADMIN_EMAILS)];
}
