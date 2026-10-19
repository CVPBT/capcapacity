// Origens confiáveis para pedidos que alteram estado (CSRF).
// Em desenvolvimento aceitamos as portas locais habituais.
const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const trustedOrigins = (() => {
  const origins = [appUrl];

  if (process.env.NODE_ENV !== "production") {
    origins.push(
      "http://localhost:3000",
      "http://localhost:3001",
      "http://localhost:3002",
    );
  }

  return origins;
})();

export function isTrustedOrigin(origin: string | null): boolean {
  if (!origin) {
    return false;
  }

  return trustedOrigins.some((allowed) => {
    try {
      return new URL(origin).origin === new URL(allowed).origin;
    } catch {
      return false;
    }
  });
}
