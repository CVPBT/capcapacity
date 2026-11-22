import { getPrisma } from "@/server/db/client";
import type { EmailLocale } from "./templates";

type UserLocaleLookup = (email: string) => Promise<string | null | undefined>;

// Os únicos locales suportados pela app são `pt` e `en`; tags como `en-US`
// ou `pt-PT` são normalizadas para a língua base. Tudo o resto cai em `pt`.
function parseEmailLocale(value?: string | null): EmailLocale | null {
  const tag = value?.trim().toLowerCase();

  if (!tag) {
    return null;
  }

  if (tag.startsWith("en")) {
    return "en";
  }

  if (tag.startsWith("pt")) {
    return "pt";
  }

  return null;
}

export function normalizeEmailLocale(value?: string | null): EmailLocale {
  return parseEmailLocale(value) ?? "pt";
}

export async function findUserLocaleByEmail(
  email: string,
): Promise<string | null> {
  const user = await getPrisma().user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { locale: true },
  });

  return user?.locale ?? null;
}

// O convite do Better Auth não transporta o locale do destinatário. Se a
// pessoa já tiver conta, usamos `user.locale`; caso contrário, o locale de
// quem convida; por fim, `pt`. A lookup nunca bloqueia o envio do convite.
export async function resolveInvitationLocale(
  invitedEmail: string,
  inviterLocale: string | null | undefined,
  lookup: UserLocaleLookup = findUserLocaleByEmail,
): Promise<EmailLocale> {
  try {
    const invitedLocale = parseEmailLocale(
      await lookup(invitedEmail.trim().toLowerCase()),
    );

    if (invitedLocale) {
      return invitedLocale;
    }
  } catch {
    // Falha de BD não pode impedir o convite; segue o fallback.
  }

  return parseEmailLocale(inviterLocale) ?? "pt";
}
