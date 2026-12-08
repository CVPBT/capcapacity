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

// Fonte única da regra de revelação: a introdução tem de estar aceite, o
// contacto marcado como revelado e as duas organizações têm de ter um contrato
// ativo com a versão atual dos termos. A assinatura é organizacional; já não
// existe aceitação de termos por pedido.
export function canRevealContact(
  record: {
    status: IntroductionStatus;
    contactRevealedAt: Date | null;
  },
  contracts: { from: boolean; to: boolean },
): boolean {
  return (
    record.status === "ACCEPTED" &&
    Boolean(record.contactRevealedAt) &&
    contracts.from &&
    contracts.to
  );
}

export type { ProtectedContact };
