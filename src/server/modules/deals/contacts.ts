import type { IntroductionStatus } from "@/generated/prisma/client";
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

// Fonte única da regra de revelação: a introdução tem de estar aceite, os
// dois termos aceites e o contacto marcado como revelado. Nunca confiar apenas
// num destes sinais.
export function canRevealContact(record: {
  status: IntroductionStatus;
  fromTermsAcceptedAt: Date | null;
  toTermsAcceptedAt: Date | null;
  contactRevealedAt: Date | null;
}): boolean {
  return (
    record.status === "ACCEPTED" &&
    Boolean(
      record.contactRevealedAt &&
        record.fromTermsAcceptedAt &&
        record.toTermsAcceptedAt,
    )
  );
}

export type { ProtectedContact };
