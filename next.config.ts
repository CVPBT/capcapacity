import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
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
