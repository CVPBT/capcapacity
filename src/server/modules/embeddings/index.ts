import { CloudflareEmbeddingProvider } from "@/server/modules/embeddings/cloudflare";
import {
  type EmbeddingRuntimeConfig,
  getEmbeddingConfig,
} from "@/server/modules/embeddings/config";
import { LocalE5EmbeddingProvider } from "@/server/modules/embeddings/local";
import { MockEmbeddingProvider } from "@/server/modules/embeddings/mock";
import type { EmbeddingProvider } from "@/server/modules/embeddings/provider";

let cachedProvider: EmbeddingProvider | undefined;
let cachedKey: string | undefined;

function providerKey(config: EmbeddingRuntimeConfig): string {
  return [
    config.provider,
    config.model,
    config.modelRevision,
    config.dimensions,
    config.localModelId,
    config.timeoutMs,
    config.loadTimeoutMs,
    config.cloudflareAccountId,
    config.cloudflareApiBaseUrl,
  ].join("|");
}

export function createEmbeddingProvider(
  config: EmbeddingRuntimeConfig = getEmbeddingConfig(),
): EmbeddingProvider {
  if (config.provider === "mock") {
    return new MockEmbeddingProvider({
      model: config.model,
      modelRevision: config.modelRevision,
      dimensions: config.dimensions,
    });
  }

  if (config.provider === "cloudflare") {
    return new CloudflareEmbeddingProvider({
      accountId: config.cloudflareAccountId,
      apiToken: config.cloudflareApiToken,
      baseUrl: config.cloudflareApiBaseUrl,
      model: config.model,
      modelRevision: config.modelRevision,
      dimensions: config.dimensions,
      timeoutMs: config.timeoutMs,
    });
  }

  return new LocalE5EmbeddingProvider({
    model: config.model,
    modelRevision: config.modelRevision,
    dimensions: config.dimensions,
    modelId: config.localModelId,
    timeoutMs: config.timeoutMs,
    loadTimeoutMs: config.loadTimeoutMs,
  });
}

/** Singleton por processo/configuração (o modelo local carrega uma vez). */
export function getEmbeddingProvider(
  config: EmbeddingRuntimeConfig = getEmbeddingConfig(),
): EmbeddingProvider {
  const key = providerKey(config);

  if (!cachedProvider || cachedKey !== key) {
    cachedProvider = createEmbeddingProvider(config);
    cachedKey = key;
  }

  return cachedProvider;
}

export function resetEmbeddingProviderForTests(): void {
  cachedProvider = undefined;
  cachedKey = undefined;
}

export type {
  EmbeddingProviderKind,
  EmbeddingRuntimeConfig,
} from "@/server/modules/embeddings/config";
export {
  getEmbeddingConfig,
  isHybridSearchEnabled,
  isVectorSearchEnabled,
} from "@/server/modules/embeddings/config";
export type {
  EmbeddingProvider,
  EmbeddingVector,
  EmbedEmbedOptions,
} from "@/server/modules/embeddings/provider";
export {
  assertDimensions,
  assertValidEmbedding,
  EmbeddingProviderError,
  normalizeEmbedding,
  toVectorLiteral,
  withTimeout,
} from "@/server/modules/embeddings/provider";
export type {
  BuildEmbeddingTextArgs,
  BuiltEmbeddingText,
  EmbeddingListingInput,
} from "@/server/modules/embeddings/text";
export {
  buildEmbeddingText,
  DOCUMENT_PREFIX,
  EMBEDDING_TEMPLATE_VERSION,
  formatPublicAttributes,
  PUBLIC_ATTRIBUTE_KEYS,
  redactPII,
} from "@/server/modules/embeddings/text";
