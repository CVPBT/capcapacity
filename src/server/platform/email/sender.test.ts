import { describe, expect, it, vi } from "vitest";
import { createEmailSender } from "@/server/platform/email/sender";
import type {
  EmailConfig,
  EmailMessage,
  EmailSenderDeps,
} from "@/server/platform/email/types";

const message: EmailMessage = {
  to: "ana@example.com",
  subject: "Teste",
  text: "Corpo do email\nhttps://app.example.com/verify?token=secret-token",
  html: "<p>Corpo do email</p>",
};

const resendConfig: EmailConfig = {
  provider: "resend",
  from: "CapCapacity <no-reply@example.com>",
  apiKey: "re_test_key",
  nodeEnv: "test",
};

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function loggerSpy() {
  return {
    info: vi.fn<(message: string) => void>(),
    error: vi.fn<(message: string) => void>(),
  };
}

function deps(
  fetchImpl: NonNullable<EmailSenderDeps["fetchImpl"]>,
  extra: Partial<EmailSenderDeps> = {},
): EmailSenderDeps {
  return {
    fetchImpl,
    sleep: vi.fn(async () => undefined),
    logger: loggerSpy(),
    ...extra,
  };
}

describe("sendEmail — provider Resend", () => {
  it("envia por HTTP com autenticação e payload correto", async () => {
    const fetchImpl = vi.fn(async () => response({ id: "email_123" }));
    const send = createEmailSender(resendConfig, deps(fetchImpl));

    await expect(send(message)).resolves.toEqual({
      ok: true,
      provider: "resend",
      id: "email_123",
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer re_test_key",
      "Content-Type": "application/json",
    });

    const payload = JSON.parse(String(init.body));
    expect(payload).toMatchObject({
      from: "CapCapacity <no-reply@example.com>",
      to: ["ana@example.com"],
      subject: "Teste",
      text: message.text,
      html: message.html,
    });
  });

  it("inclui reply_to quando o destinatário de resposta é definido", async () => {
    const fetchImpl = vi.fn(async () => response({ id: "email_1" }));
    const send = createEmailSender(resendConfig, deps(fetchImpl));

    await send({ ...message, replyTo: "help@example.com" });

    const [, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(String(init.body))).toMatchObject({
      reply_to: "help@example.com",
    });
  });

  it("repete uma vez uma falha transitória e depois envia", async () => {
    let attempts = 0;
    const fetchImpl = vi.fn(async () => {
      attempts += 1;
      return attempts === 1 ? response({}, 503) : response({ id: "ok" });
    });
    const sleep = vi.fn(async () => undefined);
    const send = createEmailSender(resendConfig, deps(fetchImpl, { sleep }));

    const result = await send(message);

    expect(result.ok).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it("não repete erros permanentes (4xx)", async () => {
    const fetchImpl = vi.fn(async () => response({}, 422));
    const sleep = vi.fn(async () => undefined);
    const send = createEmailSender(resendConfig, deps(fetchImpl, { sleep }));

    const result = await send(message);

    expect(result).toEqual({
      ok: false,
      provider: "resend",
      error: "HTTP 422",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("falha de rede não lança e tem duas tentativas no máximo", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    const send = createEmailSender(resendConfig, deps(fetchImpl));

    const result = await send(message);

    expect(result).toEqual({
      ok: false,
      provider: "resend",
      error: "falha de rede ou timeout",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("sem EMAIL_API_KEY não chama a rede e não lança", async () => {
    const fetchImpl = vi.fn(async () => response({ id: "never" }));
    const send = createEmailSender(
      { ...resendConfig, apiKey: undefined },
      deps(fetchImpl),
    );

    await expect(send(message)).resolves.toEqual({
      ok: false,
      provider: "resend",
      error: "EMAIL_API_KEY em falta",
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("logs de produção não expõem destinatário nem segredo", async () => {
    const fetchImpl = vi.fn(async () => response({ id: "email_123" }));
    const logger = loggerSpy();
    const send = createEmailSender(
      { ...resendConfig, nodeEnv: "production" },
      deps(fetchImpl, { logger }),
    );

    await send(message);

    const logged = logger.info.mock.calls.flat().join("\n");
    expect(logged).not.toContain("ana@example.com");
    expect(logged).not.toContain("re_test_key");
    expect(logged).toContain("<redacted>");
  });
});

const smtpConfig: EmailConfig = {
  provider: "smtp",
  from: "CapCapacity <no-reply@capcapacity.local>",
  smtpHost: "localhost",
  smtpPort: 1025,
  smtpSecure: false,
  nodeEnv: "test",
};

describe("sendEmail — provider SMTP (MailDev)", () => {
  it("envia pelo transporte injetado", async () => {
    const smtpSend = vi.fn(async () => "message_123");
    const send = createEmailSender(smtpConfig, deps(vi.fn(), { smtpSend }));

    await expect(send(message)).resolves.toEqual({
      ok: true,
      provider: "smtp",
      id: "message_123",
    });
    expect(smtpSend).toHaveBeenCalledWith(message);
  });

  it("repete uma falha transitória de ligação", async () => {
    let attempts = 0;
    const smtpSend = vi.fn(async () => {
      attempts += 1;

      if (attempts === 1) {
        throw Object.assign(new Error("connect failed"), {
          code: "ECONNECTION",
        });
      }

      return "message_ok";
    });
    const sleep = vi.fn(async () => undefined);
    const send = createEmailSender(
      smtpConfig,
      deps(vi.fn(), { smtpSend, sleep }),
    );

    await expect(send(message)).resolves.toMatchObject({ ok: true });
    expect(smtpSend).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it("não repete erros permanentes", async () => {
    const smtpSend = vi.fn(async () => {
      throw Object.assign(new Error("auth failed"), { code: "EAUTH" });
    });
    const sleep = vi.fn(async () => undefined);
    const send = createEmailSender(
      smtpConfig,
      deps(vi.fn(), { smtpSend, sleep }),
    );

    await expect(send(message)).resolves.toEqual({
      ok: false,
      provider: "smtp",
      error: "EAUTH",
    });
    expect(smtpSend).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("logs de produção não expõem destinatário", async () => {
    const smtpSend = vi.fn(async () => "message_123");
    const logger = loggerSpy();
    const send = createEmailSender(
      { ...smtpConfig, nodeEnv: "production" },
      deps(vi.fn(), { smtpSend, logger }),
    );

    await send(message);

    const logged = logger.info.mock.calls.flat().join("\n");
    expect(logged).not.toContain("ana@example.com");
    expect(logged).toContain("<redacted>");
  });
});

describe("sendEmail — provider console", () => {
  it("em dev regista o corpo (incluindo a ligação)", async () => {
    const fetchImpl = vi.fn(async () => response({}));
    const logger = loggerSpy();
    const send = createEmailSender(
      {
        provider: "console",
        from: "no-reply@example.com",
        nodeEnv: "development",
      },
      deps(fetchImpl, { logger }),
    );

    const result = await send(message);

    expect(result).toEqual({ ok: true, provider: "console" });
    expect(fetchImpl).not.toHaveBeenCalled();
    const logged = logger.info.mock.calls.flat().join("\n");
    expect(logged).toContain("secret-token");
    expect(logged).toContain("ana@example.com");
  });

  it("em produção omite o corpo e o destinatário", async () => {
    const logger = loggerSpy();
    const send = createEmailSender(
      {
        provider: "console",
        from: "no-reply@example.com",
        nodeEnv: "production",
      },
      deps(vi.fn(), { logger }),
    );

    await send(message);

    const logged = logger.info.mock.calls.flat().join("\n");
    expect(logged).not.toContain("secret-token");
    expect(logged).not.toContain("ana@example.com");
    expect(logged).toContain("<redacted>");
    expect(logged).toContain("corpo omitido");
  });
});
