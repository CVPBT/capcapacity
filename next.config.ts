import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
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
