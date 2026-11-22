import type { MetadataRoute } from "next";
import { absoluteUrl, siteUrl } from "@/lib/seo";

/**
 * Rotas privadas fora do índice. O mercado, detalhes e perfis de empresa são
 * públicos; a área autenticada e as APIs não são.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/*/accept-invitation",
        "/*/account",
        "/*/admin",
        "/*/app",
        "/*/company",
        "/*/forgot-password",
        "/*/onboarding",
        "/*/reset-password",
        "/*/sign-in",
        "/*/sign-up",
        "/*/team",
      ],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
    host: siteUrl(),
  };
}
