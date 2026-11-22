import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const originalRuntime = process.env.NEXT_RUNTIME;

const mocks = vi.hoisted(() => ({
  requireServerEnv: vi.fn(),
  info: vi.fn(),
  error: vi.fn(),
}));

vi.mock("./env", () => ({
  requireServerEnv: mocks.requireServerEnv,
}));

vi.mock("./server/platform/logger", () => ({
  logger: {
    info: mocks.info,
    error: mocks.error,
  },
}));

describe("instrumentação do servidor", () => {
  beforeEach(() => {
    mocks.requireServerEnv.mockReset();
    mocks.info.mockReset();
    mocks.error.mockReset();
    vi.resetModules();
    process.env.NEXT_RUNTIME = "nodejs";
  });

  afterEach(() => {
    if (originalRuntime === undefined) {
      delete process.env.NEXT_RUNTIME;
    } else {
      process.env.NEXT_RUNTIME = originalRuntime;
    }
  });

  it("valida o ambiente no arranque Node", async () => {
    const { register } = await import("./instrumentation");

    await register();

    expect(mocks.requireServerEnv).toHaveBeenCalledTimes(1);
    expect(mocks.info).toHaveBeenCalledWith(
      "server.started",
      expect.objectContaining({ nodeEnv: process.env.NODE_ENV }),
    );
  });

  it("não valida ambiente fora do runtime Node", async () => {
    process.env.NEXT_RUNTIME = "edge";
    const { register } = await import("./instrumentation");

    await register();

    expect(mocks.requireServerEnv).not.toHaveBeenCalled();
  });

  it("regista e relança a falha de configuração", async () => {
    const failure = new Error("faltam variáveis");
    mocks.requireServerEnv.mockImplementation(() => {
      throw failure;
    });
    const { register } = await import("./instrumentation");

    await expect(register()).rejects.toThrow("faltam variáveis");
    expect(mocks.error).toHaveBeenCalledWith("server.env_invalid", {
      error: failure,
    });
  });
});
