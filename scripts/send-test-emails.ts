import "dotenv/config";
import {
  createEmailSender,
  getEmailConfig,
  renderInvitationEmail,
  renderPasswordResetEmail,
  renderVerificationEmail,
} from "../src/server/platform/email";
import { parseCliArgs } from "./lib/cli";

const args = parseCliArgs();
const to = args.get("to") ?? "test@capcapacity.local";
const locale = args.get("locale") === "en" ? "en" : "pt";
const baseUrl = args.get("url") ?? "http://localhost:3000";
const send = createEmailSender(getEmailConfig());

const emails = [
  {
    name: "verificação",
    ...renderVerificationEmail({
      locale,
      name: "Conta de teste",
      url: `${baseUrl}/${locale}/sign-in?verified=1`,
    }),
  },
  {
    name: "reset",
    ...renderPasswordResetEmail({
      locale,
      name: "Conta de teste",
      url: `${baseUrl}/${locale}/reset-password?token=test-token`,
    }),
  },
  {
    name: "convite",
    ...renderInvitationEmail({
      locale,
      inviterName: "Marta Silva",
      organizationName: "Oficina Demo",
      url: `${baseUrl}/${locale}/accept-invitation/test-invitation`,
    }),
  },
];

console.log(
  `A enviar ${emails.length} emails de teste para ${to} (${locale}) via ${getEmailConfig().provider}…`,
);

for (const email of emails) {
  const result = await send({
    to,
    subject: `[teste] ${email.subject}`,
    text: email.text,
    html: email.html,
  });

  console.log(
    `${email.name}: ${result.ok ? "OK" : "FALHOU"}${result.ok && result.id ? ` (${result.id})` : ""}`,
  );
}
