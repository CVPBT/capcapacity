import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Resolução de paths do tsconfig (`@/*`) nativa do Vite.
    tsconfigPaths: true,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    // Testes de integração exigem PostgreSQL e correm via `pnpm test:integration`.
    exclude: ["**/node_modules/**", "**/*.integration.test.ts"],
  },
});
