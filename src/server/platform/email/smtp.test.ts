import { describe, expect, it, vi } from "vitest";
import {
  createSmtpSender,
  type SmtpTransport,
} from "@/server/platform/email/smtp";
import type { EmailConfig, EmailMessage } from "@/server/platform/email/types";

const config: EmailConfig = {
  provider: "smtp",
  from: "CapCapacity <no-reply@capcapacity.local>",
  smtpHost: "localhost",
  smtpPort: 1025,
  smtpSecure: false,
  nodeEnv: "test",
};

const message: EmailMessage = {
  to: "ana@example.com",
  subject: "Teste",
  text: "Corpo do email",
  html: "<p>Corpo do email</p>",
};

describe("createSmtpSender", () => {
  it("entrega o payload esperado e devolve o messageId", async () => {
    const sendMail = vi.fn<SmtpTransport["sendMail"]>(async () => ({
      messageId: "smtp-message-1",
    }));
    const send = createSmtpSender(config, { sendMail });

    await expect(send(message)).resolves.toBe("smtp-message-1");
    expect(sendMail).toHaveBeenCalledWith({
      from: config.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
  });

  it("omite html quando não existe", async () => {
    const sendMail = vi.fn<SmtpTransport["sendMail"]>(async () => ({}));
    const send = createSmtpSender(config, { sendMail });

    await send({ ...message, html: undefined });

    expect(sendMail).toHaveBeenCalledWith({
      from: config.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
  });

  it("falha de configuração no transporte é explícita", () => {
    expect(() => createSmtpSender({ ...config, smtpHost: undefined })).toThrow(
      "EMAIL_SMTP_HOST",
    );
  });
});
