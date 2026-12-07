import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Resolução de paths do tsconfig (`@/*`) nativa do Vite.
    tsconfigPaths: true,
    // Os testes correm módulos server-only diretamente em Node.
    alias: {
      "server-only": fileURLToPath(
        new URL("./src/test/server-only.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    // Testes de integração exigem PostgreSQL e correm via `pnpm test:integration`.
    exclude: ["**/node_modules/**", "**/*.integration.test.ts"],
  },
});
