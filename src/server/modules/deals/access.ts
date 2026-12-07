import { TRPCError } from "@trpc/server";
import { assertRole } from "@/server/api/trpc";
import { isManagedDealsEnabled } from "@/server/modules/deals/config";

// Papéis com permissão de escrita no fluxo de deals geridos. `viewer` pode
// consultar, mas não pedir/aceitar introduções nem movimentar milestones.

export function assertCanWriteManagedDeals(role: string): void {
  assertRole(role, ["owner", "admin", "member"]);
}

// A flag desliga apenas a criação de novos pedidos/negócios. Leituras e
// aceitações de fluxos já existentes continuam disponíveis para não deixar
// organizações bloqueadas a meio de uma introdução.
export function assertManagedDealsEnabled(): void {
  if (!isManagedDealsEnabled()) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Os deals geridos estão desativados.",
    });
  }
}

export type DealPartyRole = "buyer" | "supplier";

export function dealRoleForOrganization(
  deal: { buyerOrganizationId: string; supplierOrganizationId: string },
  organizationId: string,
): DealPartyRole | null {
  if (deal.buyerOrganizationId === organizationId) return "buyer";
  if (deal.supplierOrganizationId === organizationId) return "supplier";
  return null;
}

export function requireDealParty(
  deal: { buyerOrganizationId: string; supplierOrganizationId: string },
  organizationId: string,
): DealPartyRole {
  const role = dealRoleForOrganization(deal, organizationId);

  if (!role) {
    // Não revelar a existência de deals de outras organizações.
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  return role;
}
