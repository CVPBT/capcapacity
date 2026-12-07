export type ActionFailure = { ok: false; message: string };
export type ActionResult = { ok: true } | ActionFailure;

const KNOWN_CODES = [
  "BAD_REQUEST",
  "CONFLICT",
  "FORBIDDEN",
  "NOT_FOUND",
  "TOO_MANY_REQUESTS",
  "UNAUTHORIZED",
] as const;

type KnownCode = (typeof KNOWN_CODES)[number];

function isKnownCode(code: string): code is KnownCode {
  return (KNOWN_CODES as readonly string[]).includes(code);
}

/** Extrai o código tRPC sem depender da classe de erro no cliente. */
export function trpcErrorCode(error: unknown): string | null {
  if (!error || typeof error !== "object" || !("data" in error)) {
    return null;
  }

  const data = (error as { data?: { code?: unknown } }).data;
  return typeof data?.code === "string" ? data.code : null;
}

/**
 * Mensagem localizada para os erros esperados das mutações de deals. Os
 * detalhes do servidor não são mostrados ao utilizador (chegam em PT e podem
 * variar); o código é o contrato estável.
 */
export function actionError(
  error: unknown,
  t: (key: string) => string,
): ActionFailure {
  const code = trpcErrorCode(error);

  return {
    ok: false,
    message: t(code && isKnownCode(code) ? `errors.${code}` : "errors.UNKNOWN"),
  };
}
