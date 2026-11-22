import { describe, expect, it } from "vitest";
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

  it("rejeita EMAIL_PROVIDER desconhecido", () => {
    expect(() =>
      parseEnv({ ...base, NODE_ENV: "production", EMAIL_PROVIDER: "smtp" }),
    ).toThrow(/EMAIL_PROVIDER/);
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
