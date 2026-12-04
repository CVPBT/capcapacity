import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isEmailVerificationRequired,
  parseEnv,
  requireServerEnv,
  resolveEmailProvider,
} from "@/env";

const secret = "x".repeat(32);

const base = {
  DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
  BETTER_AUTH_SECRET: secret,
  BETTER_AUTH_URL: "http://localhost:3000",
  NEXT_PUBLIC_SITE_URL: "https://capcapacity.example",
  EMAIL_FROM: "CapCapacity <no-reply@example.com>",
  EMAIL_API_KEY: "re_test_key",
};

describe("env — email e verificação", () => {
  it("em dev/test usa console e não exige verificação", () => {
    const env = parseEnv({ ...base, NODE_ENV: "test" });

    expect(resolveEmailProvider(env)).toBe("console");
    expect(isEmailVerificationRequired(env)).toBe(false);
  });

  it("em produção usa Resend e exige verificação por omissão", () => {
    const env = parseEnv({ ...base, NODE_ENV: "production" });

    expect(resolveEmailProvider(env)).toBe("resend");
    expect(isEmailVerificationRequired(env)).toBe(true);
  });

  it("flags explícitas sobrepõem-se ao default", () => {
    const env = parseEnv({
      ...base,
      NODE_ENV: "production",
      EMAIL_PROVIDER: "console",
      REQUIRE_EMAIL_VERIFICATION: "false",
    });

    expect(resolveEmailProvider(env)).toBe("console");
    expect(isEmailVerificationRequired(env)).toBe(false);
  });

  it("REQUIRE_EMAIL_VERIFICATION aceita maiúsculas e espaços", () => {
    const env = parseEnv({
      ...base,
      NODE_ENV: "development",
      REQUIRE_EMAIL_VERIFICATION: " TRUE ",
    });

    expect(isEmailVerificationRequired(env)).toBe(true);
  });

  it("aceita EMAIL_PROVIDER smtp para MailDev local", () => {
    const env = parseEnv({
      ...base,
      NODE_ENV: "development",
      EMAIL_PROVIDER: "smtp",
      EMAIL_SMTP_HOST: "localhost",
      EMAIL_SMTP_PORT: "1025",
      EMAIL_SMTP_SECURE: "false",
    });

    expect(resolveEmailProvider(env)).toBe("smtp");
    expect(env.EMAIL_SMTP_PORT).toBe(1025);
    expect(env.EMAIL_SMTP_SECURE).toBe(false);
  });

  it("rejeita EMAIL_PROVIDER desconhecido", () => {
    expect(() =>
      parseEnv({ ...base, NODE_ENV: "production", EMAIL_PROVIDER: "mailgun" }),
    ).toThrow(/EMAIL_PROVIDER/);
  });

  it("produção com SMTP exige host e remetente", () => {
    const env = parseEnv({
      ...base,
      NODE_ENV: "production",
      EMAIL_PROVIDER: "smtp",
      EMAIL_SMTP_HOST: "smtp.example.com",
      EMAIL_FROM: undefined,
    });

    expect(() => requireServerEnv(env)).toThrow(/EMAIL_FROM/);
  });

  it("rejeita EMAIL_FROM inválido", () => {
    expect(() =>
      parseEnv({ ...base, NODE_ENV: "production", EMAIL_FROM: "not-an-email" }),
    ).toThrow(/EMAIL_FROM/);
  });

  it("produção com Resend falha cedo sem EMAIL_API_KEY/EMAIL_FROM", () => {
    const env = parseEnv({
      DATABASE_URL: base.DATABASE_URL,
      BETTER_AUTH_SECRET: secret,
      BETTER_AUTH_URL: base.BETTER_AUTH_URL,
      NODE_ENV: "production",
    });

    expect(() => requireServerEnv(env)).toThrow(/EMAIL_API_KEY/);
    expect(() => requireServerEnv(env)).toThrow(/EMAIL_FROM/);
    expect(() => requireServerEnv(env)).toThrow(/EMAIL_PROVIDER=resend/);
  });

  it("produção com Resend e configuração completa arranca", () => {
    const env = parseEnv({ ...base, NODE_ENV: "production" });

    expect(() => requireServerEnv(env)).not.toThrow();
  });

  it("produção com provider console não exige credenciais de email", () => {
    const env = parseEnv({
      DATABASE_URL: base.DATABASE_URL,
      BETTER_AUTH_SECRET: secret,
      BETTER_AUTH_URL: base.BETTER_AUTH_URL,
      NEXT_PUBLIC_SITE_URL: base.NEXT_PUBLIC_SITE_URL,
      NODE_ENV: "production",
      EMAIL_PROVIDER: "console",
    });

    expect(() => requireServerEnv(env)).not.toThrow();
  });

  it("dev não exige credenciais de email", () => {
    const env = parseEnv({
      DATABASE_URL: base.DATABASE_URL,
      NODE_ENV: "development",
    });

    expect(() => requireServerEnv(env)).not.toThrow();
  });
});

const REQUIRED_KEYS = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "NEXT_PUBLIC_SITE_URL",
] as const;

let snapshot: NodeJS.ProcessEnv;

function setNodeEnv(value: "production" | "test"): void {
  Object.defineProperty(process.env, "NODE_ENV", {
    value,
    configurable: true,
    writable: true,
    enumerable: true,
  });
}

function clearRequiredKeys(): void {
  for (const key of REQUIRED_KEYS) {
    delete process.env[key];
  }
}

describe("validação de ambiente no arranque", () => {
  beforeEach(() => {
    snapshot = { ...process.env };
    vi.resetModules();
  });

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      delete process.env[key];
    }
    Object.assign(process.env, snapshot);
    vi.resetModules();
  });

  it("não bloqueia desenvolvimento/teste sem as variáveis de produção", async () => {
    setNodeEnv("test");
    clearRequiredKeys();

    const { requireServerEnv } = await import("./env");

    expect(() => requireServerEnv()).not.toThrow();
  });

  it("falha cedo em produção e lista as variáveis em falta", async () => {
    setNodeEnv("production");
    clearRequiredKeys();
    process.env.BETTER_AUTH_SECRET = "x".repeat(32);
    process.env.EMAIL_PROVIDER = "console";

    const { requireServerEnv } = await import("./env");

    expect(() => requireServerEnv()).toThrow(/DATABASE_URL.*BETTER_AUTH_URL/);
  });

  it("permite o arranque em produção com a configuração mínima", async () => {
    setNodeEnv("production");
    process.env.DATABASE_URL =
      "postgresql://user:password@localhost:5432/capcapacity";
    process.env.BETTER_AUTH_SECRET = "x".repeat(32);
    process.env.BETTER_AUTH_URL = "https://app.example.com";
    process.env.NEXT_PUBLIC_SITE_URL = "https://example.com";
    process.env.EMAIL_PROVIDER = "console";

    const { requireServerEnv } = await import("./env");

    expect(() => requireServerEnv()).not.toThrow();
  });
});
