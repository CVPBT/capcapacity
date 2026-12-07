import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Testes de integração: precisam de PostgreSQL acessível via `DATABASE_URL`.
// Correr com `pnpm test:integration` (não entram no `pnpm test`).
export default defineConfig({
  resolve: {
    // Resolução de paths do tsconfig (`@/*`) nativa do Vite.
    tsconfigPaths: true,
    // Os testes de integração correm módulos server-only diretamente em Node.
    alias: {
      "server-only": fileURLToPath(
        new URL("./src/test/server-only.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    setupFiles: ["./src/test/integration-setup.ts"],
    include: ["src/**/*.integration.test.ts"],
    testTimeout: 15_000,
    // Os ficheiros partilham a mesma base de dados. Correr em paralelo faz
    // com que limpezas de um ficheiro (organizações/categorias) interfiram
    // com fixtures de outro; serializar é mais lento mas determinístico.
    fileParallelism: false,
    maxWorkers: 1,
  },
});
