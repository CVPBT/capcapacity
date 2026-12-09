import "dotenv/config";
import { getEmbeddingProvider } from "../src/server/modules/embeddings";
import { getEmbeddingConfig } from "../src/server/modules/embeddings/config";

const config = getEmbeddingConfig();

if (!config.vectorEnabled) {
  console.warn(
    "SEARCH_VECTOR_ENABLED=false: o smoke test continua, mas os jobs não serão criados.",
  );
}

const provider = getEmbeddingProvider(config);
const vector = await provider.embedQuery("fresagem CNC de alumínio 6082");

console.log(
  JSON.stringify(
    {
      provider: provider.id,
      model: provider.model,
      modelRevision: provider.modelRevision,
      dimensions: vector.length,
      expectedDimensions: config.dimensions,
      firstValues: vector.slice(0, 3),
    },
    null,
    2,
  ),
);

if (vector.length !== config.dimensions) {
  throw new Error(
    `Dimensões erradas: provider devolveu ${vector.length}, esperado ${config.dimensions}.`,
  );
}
