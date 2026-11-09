import { defineConfig } from "vitest/config";

// Testes de integração: precisam de PostgreSQL acessível via `DATABASE_URL`.
// Correr com `pnpm test:integration` (não entram no `pnpm test`).
export default defineConfig({
  resolve: {
    // Resolução de paths do tsconfig (`@/*`) nativa do Vite.
    tsconfigPaths: true,
  },
  test: {
    environment: "node",
    setupFiles: ["./src/test/integration-setup.ts"],
    include: ["src/**/*.integration.test.ts"],
    testTimeout: 15_000,
  },
});
