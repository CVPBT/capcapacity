import "server-only";

// Feature flag dos deals geridos (Fase 1).
//
// Só é lida no servidor: os routers e o serviço de matching importam este
// módulo, nunca um Client Component. Quando está desligada, novos pedidos e
// negócios ficam bloqueados; o contacto já revelado também deixa de ser
// devolvido (fail closed).

const TRUTHY = new Set(["1", "true", "yes", "on"]);

export function isManagedDealsEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return TRUTHY.has((env.MANAGED_DEALS_ENABLED ?? "").trim().toLowerCase());
}
