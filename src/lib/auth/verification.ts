// Interruptor temporário do produto: com `false`, o registo inicia sessão
// imediatamente e não são enviados emails de confirmação — mesmo em produção.
// Para reativar, voltar a `true`; o comportamento passa novamente a depender
// de `REQUIRE_EMAIL_VERIFICATION` / `NODE_ENV` (`isEmailVerificationRequired`).
export const EMAIL_VERIFICATION_ENABLED = false;
