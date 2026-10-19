// Abstração de envio de email.
// Em desenvolvimento regista no servidor; numa fase posterior integra um
// fornecedor transacional (ver docs/12 — decisão D8).

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export async function sendEmail(message: EmailMessage): Promise<void> {
  const from = process.env.EMAIL_FROM ?? "no-reply@capcapacity.local";

  console.info(
    `\n[email] from=${from} to=${message.to} subject="${message.subject}"\n${message.text}\n`,
  );
}
