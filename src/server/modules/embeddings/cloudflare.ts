import {
  assertDimensions,
  assertValidEmbedding,
  type EmbeddingProvider,
  EmbeddingProviderError,
  type EmbeddingVector,
  normalizeEmbedding,
  withTimeout,
} from "@/server/modules/embeddings/provider";

type CloudflareEmbeddingItem = { embedding?: number[] } | number[];

type CloudflareEmbeddingResponse = {
  data?: CloudflareEmbeddingItem[];
  result?: { data?: CloudflareEmbeddingItem[] };
};

function documentInput(text: string): string {
  const withoutPrefix = text.replace(/^passage:\s*/i, "").trim();
  // `title: none` é permitido pelo modelo; o título continua no corpo do texto.
  return `title: none | text: ${withoutPrefix}`;
}

function queryInput(text: string): string {
  return `task: search result | query: ${text.trim()}`;
}

function readVectors(payload: CloudflareEmbeddingResponse): unknown[] {
  const items = payload.data ?? payload.result?.data;

  if (!Array.isArray(items)) {
    return [];
  }

  return items.map((item) => (Array.isArray(item) ? item : item.embedding));
}

export class CloudflareEmbeddingProvider implements EmbeddingProvider {
  readonly id: string;
  readonly model: string;
  readonly modelRevision: string;
  readonly dimensions: number;
  readonly costPerMillionTokensUsd = 0.0017;
  readonly accountId: string;
  readonly apiToken: string;
  readonly baseUrl: string;
  readonly timeoutMs: number;

  constructor(options: {
    accountId: string;
    apiToken: string;
    baseUrl: string;
    model: string;
    modelRevision: string;
    dimensions: number;
    timeoutMs?: number;
  }) {
    if (!options.accountId || !options.apiToken) {
      throw new EmbeddingProviderError(
        "UNSUPPORTED",
        "O provider Cloudflare exige CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN.",
      );
    }

    this.accountId = options.accountId;
    this.apiToken = options.apiToken;
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.model = options.model;
    this.modelRevision = options.modelRevision;
    this.dimensions = assertDimensions(options.dimensions);
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.id = `cloudflare:${this.model}`;
  }

  private async request(inputs: string[], timeoutMs: number) {
    const body: Record<string, unknown> = {
      input: inputs,
    };

    // O default do modelo é 768; só enviamos dimensões quando é diferente.
    if (this.dimensions !== 768) {
      body.dimensions = this.dimensions;
    }

    const response = await withTimeout(
      fetch(
        `${this.baseUrl}/accounts/${encodeURIComponent(this.accountId)}/ai/run/${this.model}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.apiToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        },
      ),
      timeoutMs,
      "Embedding na Cloudflare",
    );

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      throw new EmbeddingProviderError(
        "UNAVAILABLE",
        `Cloudflare devolveu HTTP ${response.status}: ${detail}`,
      );
    }

    const payload = (await response.json()) as CloudflareEmbeddingResponse;
    const rawVectors = readVectors(payload);

    if (rawVectors.length !== inputs.length) {
      throw new EmbeddingProviderError(
        "INVALID_OUTPUT",
        `Cloudflare devolveu ${rawVectors.length} vetor(es) para ${inputs.length} input(s).`,
      );
    }

    return rawVectors.map((raw) => {
      assertValidEmbedding(raw, this.dimensions);
      const normalized = normalizeEmbedding(raw);
      assertValidEmbedding(normalized, this.dimensions);
      return normalized;
    });
  }

  async embedDocuments(
    texts: readonly string[],
    options?: { timeoutMs?: number },
  ): Promise<EmbeddingVector[]> {
    if (texts.length === 0) {
      return [];
    }

    return this.request(
      texts.map(documentInput),
      options?.timeoutMs ?? this.timeoutMs,
    );
  }

  async embedQuery(
    text: string,
    options?: { timeoutMs?: number },
  ): Promise<EmbeddingVector> {
    const [vector] = await this.request(
      [queryInput(text)],
      options?.timeoutMs ?? this.timeoutMs,
    );

    if (!vector) {
      throw new EmbeddingProviderError(
        "INVALID_OUTPUT",
        "Cloudflare não devolveu vetor para a query.",
      );
    }

    return vector;
  }
}
