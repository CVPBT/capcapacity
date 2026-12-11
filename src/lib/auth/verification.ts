// Interruptor global da verificação de email. Com `true`, o comportamento
// depende de `REQUIRE_EMAIL_VERIFICATION` / `NODE_ENV`
// (`isEmailVerificationRequired`). Com `false`, funciona como bypass
// temporário: o registo inicia sessão imediatamente e não sai email de
// confirmação, mesmo em produção.
export const EMAIL_VERIFICATION_ENABLED = true;
