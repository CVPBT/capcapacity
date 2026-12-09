import { createTransport } from "nodemailer";
import type { EmailConfig, EmailMessage, SmtpSend } from "./types";

type SmtpEnvelope = {
  from: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
};

export type SmtpTransport = {
  sendMail: (message: SmtpEnvelope) => Promise<{ messageId?: string }>;
};

export function createSmtpTransport(config: EmailConfig): SmtpTransport {
  if (!config.smtpHost) {
    const error = new Error("EMAIL_SMTP_HOST em falta");
    error.name = "SMTP_CONFIG";
    throw error;
  }

  return createTransport({
    host: config.smtpHost,
    port: config.smtpPort ?? 1025,
    secure: config.smtpSecure ?? false,
    ...(config.smtpUser
      ? {
          auth: {
            user: config.smtpUser,
            pass: config.smtpPassword ?? "",
          },
        }
      : {}),
    connectionTimeout: config.timeoutMs ?? 5_000,
    greetingTimeout: config.timeoutMs ?? 5_000,
    socketTimeout: config.timeoutMs ?? 5_000,
  }) as unknown as SmtpTransport;
}

/**
 * Envia por SMTP (MailDev local ou servidor SMTP próprio).
 *
 * A função recebe o transporte por injeção para que os testes possam validar
 * o payload sem abrir uma ligação real. O timeout é aplicado pelo nodemailer
 * nas fases de ligação, saudação e socket.
 */
export function createSmtpSender(
  config: EmailConfig,
  transport: SmtpTransport = createSmtpTransport(config),
): SmtpSend {
  return async (message: EmailMessage) => {
    const info = await transport.sendMail({
      from: config.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      ...(message.html ? { html: message.html } : {}),
      ...(message.replyTo ? { replyTo: message.replyTo } : {}),
    });

    return typeof info.messageId === "string" ? info.messageId : undefined;
  };
}
