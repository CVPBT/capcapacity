export type EmailProvider = "console" | "resend" | "smtp";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  /** Endereço para onde vão as respostas (omitido = sem Reply-To). */
  replyTo?: string;
};

export type EmailDeliveryResult =
  | { ok: true; provider: EmailProvider; id?: string }
  | { ok: false; provider: EmailProvider; error: string };

export type EmailConfig = {
  provider: EmailProvider;
  from: string;
  apiKey?: string;
  /** SMTP local (MailDev) ou servidor SMTP próprio. */
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpUser?: string;
  smtpPassword?: string;
  nodeEnv: "development" | "test" | "production";
  /** Tempo máximo por tentativa (omitido = 5 s). */
  timeoutMs?: number;
  /** Tentativas totais para falhas transitórias (omitido = 2). */
  maxAttempts?: number;
};

export type EmailLogger = {
  info: (message: string) => void;
  error: (message: string) => void;
};

export type SmtpSend = (message: EmailMessage) => Promise<string | undefined>;

export type EmailSenderDeps = {
  fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
  sleep?: (ms: number) => Promise<void>;
  logger?: EmailLogger;
  /** Injetado nos testes; por omissão usa nodemailer. */
  smtpSend?: SmtpSend;
};
