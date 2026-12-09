import { getEmailConfig } from "./config";
import { createEmailSender } from "./sender";
import type { EmailMessage } from "./types";

export { getEmailConfig } from "./config";
export {
  findUserLocaleByEmail,
  normalizeEmailLocale,
  resolveInvitationLocale,
} from "./locale";
export { createEmailSender } from "./sender";
export {
  createSmtpSender,
  createSmtpTransport,
  type SmtpTransport,
} from "./smtp";
export type {
  EmailLocale,
  InvitationEmailInput,
  PasswordResetEmailInput,
  RenderedEmail,
  VerificationEmailInput,
} from "./templates";
export {
  escapeHtml,
  renderInvitationEmail,
  renderPasswordResetEmail,
  renderVerificationEmail,
} from "./templates";
export type {
  EmailConfig,
  EmailDeliveryResult,
  EmailMessage,
  EmailProvider,
} from "./types";

// Respostas aos emails transacionais vão para o suporte, não para o
// `no-reply@` (que ninguém lê).
const DEFAULT_REPLY_TO = "help@capcapacity.tech";

// Ponto único de envio. Nunca lança: uma falha do fornecedor não pode
// interromper o registo, a recuperação ou o convite.
export async function sendEmail(message: EmailMessage): Promise<void> {
  await createEmailSender(getEmailConfig())({
    replyTo: DEFAULT_REPLY_TO,
    ...message,
  });
}
