/**
 * Sanitiza um destino de redirecionamento vindo da query string.
 *
 * Só aceita caminhos internos absolutos (`/algo`). Rejeita URLs absolutas,
 * protocol-relative (`//evil.example`), backslashes e esquemas, para evitar
 * open redirects depois do login.
 */
export function safeNextPath(
  value: string | string[] | null | undefined,
): string | null {
  const candidate = Array.isArray(value) ? value[0] : value;

  if (!candidate) {
    return null;
  }

  const trimmed = candidate.trim();

  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return null;
  }

  if (trimmed.includes("\\") || /^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return null;
  }

  return trimmed;
}
