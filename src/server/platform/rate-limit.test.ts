import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkRateLimit, resetRateLimit } from "./rate-limit";

describe("rate limiting em memória", () => {
  beforeEach(() => {
    resetRateLimit();
    vi.useRealTimers();
  });

  it("permite até ao limite e bloqueia depois", () => {
    expect(checkRateLimit("user:1", 2, 1_000).ok).toBe(true);
    expect(checkRateLimit("user:1", 2, 1_000).ok).toBe(true);
    expect(checkRateLimit("user:1", 2, 1_000).ok).toBe(false);
  });

  it("isola chaves diferentes", () => {
    expect(checkRateLimit("user:1", 1, 1_000).ok).toBe(true);
    expect(checkRateLimit("user:2", 1, 1_000).ok).toBe(true);
    expect(checkRateLimit("user:1", 1, 1_000).ok).toBe(false);
  });

  it("reinicia após a janela", () => {
    vi.useFakeTimers();

    expect(checkRateLimit("user:3", 1, 1_000).ok).toBe(true);
    expect(checkRateLimit("user:3", 1, 1_000).ok).toBe(false);

    vi.advanceTimersByTime(1_001);

    expect(checkRateLimit("user:3", 1, 1_000).ok).toBe(true);
  });
});
