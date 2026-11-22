import {
  assertDimensions,
  assertValidEmbedding,
  type EmbeddingProvider,
  EmbeddingProviderError,
  type EmbeddingVector,
  withTimeout,
} from "@/server/modules/embeddings/provider";

type FeatureExtractionOutput = {
  tolist(): number[][];
};

type FeatureExtractor = (
  texts: string[],
  options: { pooling: "mean"; normalize: true },
) => Promise<FeatureExtractionOutput>;

const extractorCache = new Map<string, Promise<FeatureExtractor>>();

function ensurePrefix(text: string, prefix: "query" | "passage"): string {
  const normalized = text.trim();
  return normalized.startsWith(`${prefix}:`)
    ? normalized
    : `${prefix}: ${normalized}`;
}

async function loadExtractor(
  modelId: string,
  cacheKey: string,
): Promise<FeatureExtractor> {
  const { pipeline } = await import("@huggingface/transformers");

  // `q8` reduz o modelo ONNX para a ordem das centenas de MB e mantém a
  // inferência em CPU aceitável. O download só acontece na primeira chamada
  // (nunca no build nem no import deste módulo).
  const extractor = await pipeline("feature-extraction", modelId, {
    dtype: "q8",
    device: "cpu",
  });

  if (typeof extractor !== "function") {
    throw new EmbeddingProviderError(
      "UNAVAILABLE",
      `Pipeline de feature-extraction inválido para ${modelId}.`,
    );
  }

  extractorCache.set(cacheKey, Promise.resolve(extractor as FeatureExtractor));
  return extractor as FeatureExtractor;
}

function getExtractor(modelId: string): Promise<FeatureExtractor> {
  const existing = extractorCache.get(modelId);

  if (existing) {
    return existing;
  }

  const loading = loadExtractor(modelId, modelId).catch((error: unknown) => {
    // Uma falha de download/carregamento não deve ficar em cache para sempre.
    extractorCache.delete(modelId);
    throw new EmbeddingProviderError(
      "UNAVAILABLE",
      `Não foi possível carregar o modelo local ${modelId}.`,
      error,
    );
  });

  extractorCache.set(modelId, loading);
  return loading;
}

export function resetLocalProviderForTests(): void {
  extractorCache.clear();
}

/**
 * Provider local `multilingual-e5-small` @384 via Transformers.js/ONNX.
 *
 * - singleton por `EMBEDDING_LOCAL_MODEL_ID` (o modelo carrega uma vez);
 * - prefixos obrigatórios `query: ` / `passage: `;
 * - batch pequeno para não esgotar RAM em CPU partilhada com o Next.js;
 * - timeout explícito e erro tipado.
 */
export class LocalE5EmbeddingProvider implements EmbeddingProvider {
  readonly id: string;
  readonly model: string;
  readonly modelRevision: string;
  readonly dimensions: number;
  readonly costPerMillionTokensUsd = 0;
  readonly modelId: string;
  readonly timeoutMs: number;
  readonly loadTimeoutMs: number;
  readonly maxBatchSize: number;

  constructor(options?: {
    model?: string;
    modelRevision?: string;
    dimensions?: number;
    modelId?: string;
    timeoutMs?: number;
    loadTimeoutMs?: number;
    maxBatchSize?: number;
  }) {
    this.model = options?.model ?? "multilingual-e5-small";
    this.modelRevision = options?.modelRevision ?? "xenova-onnx-q8-v1";
    this.dimensions = assertDimensions(options?.dimensions ?? 384);
    this.modelId = options?.modelId ?? "Xenova/multilingual-e5-small";
    this.timeoutMs = options?.timeoutMs ?? 30_000;
    this.loadTimeoutMs = options?.loadTimeoutMs ?? 300_000;
    this.maxBatchSize = options?.maxBatchSize ?? 8;
    this.id = `local:${this.model}:${this.modelId}`;
  }

  private async run(
    texts: string[],
    timeoutMs: number,
  ): Promise<EmbeddingVector[]> {
    // O primeiro carregamento pode incluir download do modelo; tem um
    // timeout próprio, maior do que o de uma inferência.
    const extractor = await withTimeout(
      getExtractor(this.modelId),
      this.loadTimeoutMs,
      `Carregamento de ${this.modelId}`,
    );

    const vectors: EmbeddingVector[] = [];

    for (let index = 0; index < texts.length; index += this.maxBatchSize) {
      const batch = texts.slice(index, index + this.maxBatchSize);
      const output = await withTimeout(
        extractor(batch, { pooling: "mean", normalize: true }),
        timeoutMs,
        `Embedding de ${batch.length} documento(s)`,
      );
      const list = output.tolist();

      if (list.length !== batch.length) {
        throw new EmbeddingProviderError(
          "INVALID_OUTPUT",
          `Provider devolveu ${list.length} vetores para ${batch.length} textos.`,
        );
      }

      for (const vector of list) {
        assertValidEmbedding(vector, this.dimensions);
        vectors.push(vector);
      }
    }

    return vectors;
  }

  async embedDocuments(
    texts: readonly string[],
    options?: { timeoutMs?: number },
  ): Promise<EmbeddingVector[]> {
    if (texts.length === 0) {
      return [];
    }

    const prepared = texts.map((text) => ensurePrefix(text, "passage"));
    return this.run(prepared, options?.timeoutMs ?? this.timeoutMs);
  }

  async embedQuery(
    text: string,
    options?: { timeoutMs?: number },
  ): Promise<EmbeddingVector> {
    const prepared = ensurePrefix(text, "query");
    const [vector] = await this.run(
      [prepared],
      options?.timeoutMs ?? this.timeoutMs,
    );

    if (!vector) {
      throw new EmbeddingProviderError(
        "INVALID_OUTPUT",
        "Provider não devolveu vetor para a consulta.",
      );
    }

    return vector;
  }
}
