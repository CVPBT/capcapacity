export type ProtectedContact = {
  name: string | null;
  email: string | null;
  phone: string | null;
};

export function parseProtectedContact(
  metadata: string | null,
): ProtectedContact {
  if (!metadata) {
    return { name: null, email: null, phone: null };
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(metadata);
  } catch {
    return { name: null, email: null, phone: null };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { name: null, email: null, phone: null };
  }

  const record = parsed as Record<string, unknown>;

  function text(key: string): string | null {
    const value = record[key];
    return typeof value === "string" && value.trim().length > 0
      ? value.trim()
      : null;
  }

  return {
    name: text("contactName"),
    email: text("contactEmail"),
    phone: text("contactPhone"),
  };
}

export function hasProtectedContact(contact: ProtectedContact): boolean {
  return Boolean(contact.name || contact.email || contact.phone);
}
