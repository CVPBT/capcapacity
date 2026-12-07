import {
  hasProtectedContact,
  type ProtectedContact,
  parseProtectedContact,
} from "@/server/modules/contacts/parse";

// Os contactos vivem em `organization.metadata` e só são lidos depois de o
// serviço confirmar que a introdução/deal os permite devolver. O resultado
// nunca é escrito em logs.

export function organizationContact(
  metadata: string | null,
): ProtectedContact | null {
  const contact = parseProtectedContact(metadata);
  return hasProtectedContact(contact) ? contact : null;
}

export type { ProtectedContact };
