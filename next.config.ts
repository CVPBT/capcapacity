import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { buildSecurityHeaders } from "./src/server/platform/security-headers";

// Em produção usamos o provider Cloudflare; o provider local só é necessário
// quando EMBEDDING_PROVIDER=local (dev/fallback). Nesse caso não excluímos o
// Transformers.js do trace, para o provider local continuar a funcionar.
const usesLocalEmbeddings =
  (process.env.EMBEDDING_PROVIDER ?? "local").trim().toLowerCase() === "local";

const nextConfig: NextConfig = {
  // Imagem mínima para produção: `.next/standalone` inclui só os ficheiros
  // rastreados pelo Next. Ver Dockerfile e docs/runbook.md.
  output: "standalone",
  poweredByHeader: false,
  // O provider local de embeddings carrega ONNX/Transformers.js em runtime
  // (dynamic import). Não empacotar os binários nativos no bundle do servidor.
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node"],
  // Sem provider local, o Transformers.js/ONNX não é usado em runtime.
  // Excluí-lo do trace evita ~9 MB de binários no bundle de cada função.
  ...(usesLocalEmbeddings
    ? {}
    : {
        outputFileTracingExcludes: {
          "/*": [
            "node_modules/@huggingface/transformers/**",
            "node_modules/onnxruntime-node/**",
            "node_modules/onnxruntime-web/**",
          ],
        },
      }),
  cacheComponents: true,
  partialPrefetching: true,
  devIndicators: false,
  experimental: {
    agentUpgrade: "security",
    // Workaround para um bug do Turbopack no Next 16.4: ao reiniciar o
    // `next dev` com a cache de desenvolvimento já preenchida, o browser
    // entra num ciclo de reloads (GET /<rota> + "Compiled" sem parar).
    // Ver https://github.com/vercel/next.js/issues/100267
    turbopackFileSystemCacheForDev: false,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: buildSecurityHeaders({
          isProduction: process.env.NODE_ENV === "production",
          appUrl: process.env.NEXT_PUBLIC_APP_URL,
        }),
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/:locale/offers",
        destination: "/:locale/market?tab=offers",
        permanent: false,
      },
      {
        source: "/:locale/needs",
        destination: "/:locale/market?tab=needs",
        permanent: false,
      },
      {
        source: "/:locale/discover",
        destination: "/:locale/market",
        permanent: false,
      },
      {
        source: "/:locale/app/offers/:path*",
        destination: "/:locale/company/offers/:path*",
        permanent: false,
      },
      {
        source: "/:locale/app/needs/:path*",
        destination: "/:locale/company/needs/:path*",
        permanent: false,
      },
      {
        source: "/:locale/team",
        destination: "/:locale/company/team",
        permanent: false,
      },
    ];
  },
};

const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
