import {
  assertDimensions,
  EmbeddingProviderError,
} from "@/server/modules/embeddings/provider";

export type EmbeddingProviderKind = "local" | "mock";

export type EmbeddingRuntimeConfig = {
  provider: EmbeddingProviderKind;
  model: string;
  modelRevision: string;
  dimensions: number;
  localModelId: string;
  timeoutMs: number;
  loadTimeoutMs: number;
  vectorEnabled: boolean;
  hybridEnabled: boolean;
};

const DEFAULTS = {
  provider: "local" as const,
  model: "multilingual-e5-small",
  modelRevision: "xenova-onnx-q8-v1",
  dimensions: 384,
  localModelId: "Xenova/multilingual-e5-small",
  timeoutMs: 30_000,
  loadTimeoutMs: 300_000,
};

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }

  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

function parsePositiveInteger(
  value: string | undefined,
  fallback: number,
  name: string,
): number {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new EmbeddingProviderError(
      "UNSUPPORTED",
      `${name} deve ser um inteiro positivo (recebido: ${value}).`,
    );
  }

  return parsed;
}

function parseProvider(value: string | undefined): EmbeddingProviderKind {
  const normalized = (value ?? DEFAULTS.provider).trim().toLowerCase();

  if (normalized === "local" || normalized === "mock") {
    return normalized;
  }

  throw new EmbeddingProviderError(
    "UNSUPPORTED",
    `EMBEDDING_PROVIDER="${value}" não suportado. Usa "local" ou "mock".`,
  );
}

/**
 * Lê a configuração no momento da chamada (nunca no import): os testes e os
 * scripts podem alternar flags/modelo sem reiniciar o processo.
 */
export function getEmbeddingConfig(
  env: NodeJS.ProcessEnv = process.env,
): EmbeddingRuntimeConfig {
  const dimensions = assertDimensions(
    parsePositiveInteger(
      env.EMBEDDING_DIMENSIONS,
      DEFAULTS.dimensions,
      "EMBEDDING_DIMENSIONS",
    ),
  );

  return {
    provider: parseProvider(env.EMBEDDING_PROVIDER),
    model: env.EMBEDDING_MODEL?.trim() || DEFAULTS.model,
    modelRevision:
      env.EMBEDDING_MODEL_REVISION?.trim() || DEFAULTS.modelRevision,
    dimensions,
    localModelId: env.EMBEDDING_LOCAL_MODEL_ID?.trim() || DEFAULTS.localModelId,
    timeoutMs: parsePositiveInteger(
      env.EMBEDDING_TIMEOUT_MS,
      DEFAULTS.timeoutMs,
      "EMBEDDING_TIMEOUT_MS",
    ),
    loadTimeoutMs: parsePositiveInteger(
      env.EMBEDDING_LOAD_TIMEOUT_MS,
      DEFAULTS.loadTimeoutMs,
      "EMBEDDING_LOAD_TIMEOUT_MS",
    ),
    // As flags são opt-in: sem configuração explícita, a pesquisa fica lexical.
    vectorEnabled: parseBoolean(env.SEARCH_VECTOR_ENABLED, false),
    hybridEnabled: parseBoolean(env.SEARCH_HYBRID_ENABLED, false),
  };
}

export function isVectorSearchEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return getEmbeddingConfig(env).vectorEnabled;
}

export function isHybridSearchEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return getEmbeddingConfig(env).hybridEnabled;
}
