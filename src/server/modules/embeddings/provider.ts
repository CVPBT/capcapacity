export type EmbeddingVector = number[];

export type EmbedEmbedOptions = {
  /** Timeout por chamada ao provider. */
  timeoutMs?: number;
};

/**
 * Contrato mínimo de um provider de embeddings. O worker e a pesquisa
 * dependem apenas desta interface; o modelo local e o mock são
 * substituíveis sem tocar no pipeline.
 */
export interface EmbeddingProvider {
  /** Identificador estável do provider (ex.: `local:multilingual-e5-small`). */
  readonly id: string;
  /** Nome lógico guardado em `embeddings.model`. */
  readonly model: string;
  /** Revisão guardada em `embeddings.modelRevision`. */
  readonly modelRevision: string;
  /** Dimensão esperada de cada vetor. */
  readonly dimensions: number;
  /** Custo estimado por 1M tokens (0 no modelo local). */
  readonly costPerMillionTokensUsd: number;

  embedDocuments(
    texts: readonly string[],
    options?: EmbedEmbedOptions,
  ): Promise<EmbeddingVector[]>;

  embedQuery(
    text: string,
    options?: EmbedEmbedOptions,
  ): Promise<EmbeddingVector>;
}

export type EmbeddingProviderErrorCode =
  | "TIMEOUT"
  | "UNAVAILABLE"
  | "INVALID_OUTPUT"
  | "UNSUPPORTED";

export class EmbeddingProviderError extends Error {
  readonly code: EmbeddingProviderErrorCode;

  constructor(
    code: EmbeddingProviderErrorCode,
    message: string,
    cause?: unknown,
  ) {
    super(message, { cause });
    this.name = "EmbeddingProviderError";
    this.code = code;
  }
}

export const MIN_EMBEDDING_DIMENSIONS = 128;
export const MAX_EMBEDDING_DIMENSIONS = 3_072;

export function assertDimensions(dimensions: number): number {
  if (
    !Number.isInteger(dimensions) ||
    dimensions < MIN_EMBEDDING_DIMENSIONS ||
    dimensions > MAX_EMBEDDING_DIMENSIONS
  ) {
    throw new EmbeddingProviderError(
      "INVALID_OUTPUT",
      `Dimensão inválida: ${dimensions}. Esperado inteiro entre ${MIN_EMBEDDING_DIMENSIONS} e ${MAX_EMBEDDING_DIMENSIONS}.`,
    );
  }

  return dimensions;
}

/**
 * Valida dimensão, finitude e não-nulidade. Não normaliza: os providers
 * devem devolver vetores normalizados (cosseno = produto interno).
 */
export function assertValidEmbedding(
  vector: unknown,
  dimensions: number,
): asserts vector is EmbeddingVector {
  assertDimensions(dimensions);

  if (!Array.isArray(vector) || vector.length !== dimensions) {
    const length = Array.isArray(vector) ? vector.length : "N/A";
    throw new EmbeddingProviderError(
      "INVALID_OUTPUT",
      `Vetor com dimensão ${length}; esperado ${dimensions}.`,
    );
  }

  let nonZero = false;

  for (const value of vector) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new EmbeddingProviderError(
        "INVALID_OUTPUT",
        "Vetor contém valores não finitos.",
      );
    }

    if (value !== 0) {
      nonZero = true;
    }
  }

  if (!nonZero) {
    throw new EmbeddingProviderError(
      "INVALID_OUTPUT",
      "Vetor nulo não pode ser usado em pesquisa por cosseno.",
    );
  }
}

/** Serializa um vetor como literal pgvector (nunca interpolar input). */
export function toVectorLiteral(vector: readonly number[]): string {
  for (const value of vector) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new EmbeddingProviderError(
        "INVALID_OUTPUT",
        "Vetor contém valores não finitos.",
      );
    }
  }

  return `[${vector.join(",")}]`;
}

/** Normaliza para norma 1; útil para providers que não o fazem. */
export function normalizeEmbedding(vector: readonly number[]): EmbeddingVector {
  let norm = 0;

  for (const value of vector) {
    norm += value * value;
  }

  norm = Math.sqrt(norm);

  if (!Number.isFinite(norm) || norm === 0) {
    throw new EmbeddingProviderError(
      "INVALID_OUTPUT",
      "Não é possível normalizar um vetor nulo.",
    );
  }

  return vector.map((value) => value / norm);
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return promise;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new EmbeddingProviderError(
              "TIMEOUT",
              `${label} excedeu ${timeoutMs} ms.`,
            ),
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}
