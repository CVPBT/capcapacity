import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

/**
 * A área de descoberta, os detalhes e os perfis de empresa exigem sessão e
 * ficam fora do índice.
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
        "/*/companies",
        "/*/forgot-password",
        "/*/market",
        "/*/matches",
        "/*/needs",
        "/*/offers",
        "/*/onboarding",
        "/*/reset-password",
        "/*/sign-in",
        "/*/sign-up",
        "/*/team",
      ],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
