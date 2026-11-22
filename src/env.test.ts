import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const REQUIRED_KEYS = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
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

    const { requireServerEnv } = await import("./env");

    expect(() => requireServerEnv()).toThrow(/DATABASE_URL.*BETTER_AUTH_URL/);
  });

  it("permite o arranque em produção com a configuração mínima", async () => {
    setNodeEnv("production");
    process.env.DATABASE_URL =
      "postgresql://user:password@localhost:5432/capcapacity";
    process.env.BETTER_AUTH_SECRET = "x".repeat(32);
    process.env.BETTER_AUTH_URL = "https://app.example.com";

    const { requireServerEnv } = await import("./env");

    expect(() => requireServerEnv()).not.toThrow();
  });
});
