import { afterEach, describe, expect, it, vi } from "vitest";
import { CloudflareEmbeddingProvider } from "@/server/modules/embeddings/cloudflare";

const dimensions = 128;

function provider() {
  return new CloudflareEmbeddingProvider({
    accountId: "account-id",
    apiToken: "api-token",
    baseUrl: "https://api.cloudflare.com/client/v4/",
    model: "@cf/google/embeddinggemma-2",
    modelRevision: "cloudflare-test",
    dimensions,
  });
}

function embedding(first: number) {
  return [first, ...Array.from({ length: dimensions - 1 }, () => 0)];
}

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("provider Cloudflare", () => {
  it("formata documentos e queries e normaliza os vetores", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as {
        input: string[];
      };

      return jsonResponse({
        data: body.input.map((_, index) => ({
          embedding: embedding(index === 0 ? 2 : 3),
        })),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const cloudflare = provider();
    const [documentVector] = await cloudflare.embedDocuments([
      "passage: Fresagem CNC. Descrição. Categoria: Produção CNC",
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(
      "https://api.cloudflare.com/client/v4/accounts/account-id/ai/run/@cf/google/embeddinggemma-2",
    );
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      "Bearer api-token",
    );

    const documentBody = JSON.parse(String(init?.body)) as {
      input: string[];
      dimensions: number;
    };
    expect(documentBody.input[0]).toBe(
      "title: none | text: Fresagem CNC. Descrição. Categoria: Produção CNC",
    );
    expect(documentBody.dimensions).toBe(dimensions);
    expect(documentVector?.[0]).toBe(1);

    const queryVector = await cloudflare.embedQuery("fresagem de alumínio");
    const [, queryInit] = fetchMock.mock.calls[1] ?? [];
    const queryBody = JSON.parse(String(queryInit?.body)) as {
      input: string[];
    };
    expect(queryBody.input[0]).toBe(
      "task: search result | query: fresagem de alumínio",
    );
    expect(queryVector[0]).toBe(1);
  });

  it("falha com credenciais em falta", () => {
    expect(
      () =>
        new CloudflareEmbeddingProvider({
          accountId: "",
          apiToken: "",
          baseUrl: "https://api.cloudflare.com/client/v4",
          model: "@cf/google/embeddinggemma-2",
          modelRevision: "rev",
          dimensions,
        }),
    ).toThrow(/CLOUDFLARE_ACCOUNT_ID/);
  });

  it("traduz erros HTTP para EmbeddingProviderError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("rate limited", { status: 429 })),
    );

    await expect(provider().embedDocuments(["texto"])).rejects.toThrow(
      /HTTP 429/,
    );
  });
});
