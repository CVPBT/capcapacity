import { env, resolveEmailProvider } from "@/env";
import type { EmailConfig } from "./types";

// Configuração efetiva do envio de email. Em dev/test o provider por omissão
// é `console`; em produção é `resend` (ver `src/env.ts`).
export function getEmailConfig(): EmailConfig {
  return {
    provider: resolveEmailProvider(env),
    from: env.EMAIL_FROM ?? "no-reply@capcapacity.local",
    apiKey: env.EMAIL_API_KEY,
    smtpHost: env.EMAIL_SMTP_HOST,
    smtpPort: env.EMAIL_SMTP_PORT,
    smtpSecure: env.EMAIL_SMTP_SECURE,
    smtpUser: env.EMAIL_SMTP_USER,
    smtpPassword: env.EMAIL_SMTP_PASSWORD,
    nodeEnv: env.NODE_ENV,
  };
}
