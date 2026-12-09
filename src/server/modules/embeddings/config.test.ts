import { describe, expect, it } from "vitest";
import {
  getEmbeddingConfig,
  isHybridSearchEnabled,
  isVectorSearchEnabled,
} from "@/server/modules/embeddings/config";

describe("configuração de embeddings", () => {
  it("usa defaults seguros (vector desligado) sem variáveis", () => {
    const config = getEmbeddingConfig({} as unknown as NodeJS.ProcessEnv);

    expect(config.provider).toBe("local");
    expect(config.model).toBe("multilingual-e5-small");
    expect(config.dimensions).toBe(384);
    expect(config.vectorEnabled).toBe(false);
    expect(config.hybridEnabled).toBe(false);
    expect(isVectorSearchEnabled({} as unknown as NodeJS.ProcessEnv)).toBe(
      false,
    );
  });

  it("lê flags, modelo e timeout", () => {
    const env = {
      EMBEDDING_PROVIDER: "mock",
      EMBEDDING_MODEL: "mock-model",
      EMBEDDING_MODEL_REVISION: "rev",
      EMBEDDING_DIMENSIONS: "128",
      EMBEDDING_TIMEOUT_MS: "5000",
      EMBEDDING_LOAD_TIMEOUT_MS: "60000",
      SEARCH_VECTOR_ENABLED: "true",
      SEARCH_HYBRID_ENABLED: "1",
    } as unknown as NodeJS.ProcessEnv;

    const config = getEmbeddingConfig(env);

    expect(config.provider).toBe("mock");
    expect(config.model).toBe("mock-model");
    expect(config.modelRevision).toBe("rev");
    expect(config.dimensions).toBe(128);
    expect(config.timeoutMs).toBe(5_000);
    expect(config.loadTimeoutMs).toBe(60_000);
    expect(isVectorSearchEnabled(env)).toBe(true);
    expect(isHybridSearchEnabled(env)).toBe(true);
  });

  it("lê defaults do provider Cloudflare", () => {
    const config = getEmbeddingConfig({
      EMBEDDING_PROVIDER: "cloudflare",
      CLOUDFLARE_ACCOUNT_ID: "acc",
      CLOUDFLARE_API_TOKEN: "token",
    } as unknown as NodeJS.ProcessEnv);

    expect(config.provider).toBe("cloudflare");
    expect(config.model).toBe("@cf/google/embeddinggemma-2");
    expect(config.modelRevision).toBe("cloudflare-embeddinggemma-2-2026-11");
    expect(config.dimensions).toBe(768);
    expect(config.cloudflareAccountId).toBe("acc");
    expect(config.cloudflareApiToken).toBe("token");
  });

  it("falha cedo com provider/dimensões inválidos", () => {
    expect(() =>
      getEmbeddingConfig({
        EMBEDDING_PROVIDER: "openai",
      } as unknown as NodeJS.ProcessEnv),
    ).toThrow(/não suportado/);

    expect(() =>
      getEmbeddingConfig({
        EMBEDDING_DIMENSIONS: "10",
      } as unknown as NodeJS.ProcessEnv),
    ).toThrow(/Dimensão inválida/);
  });
});
