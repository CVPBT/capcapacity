import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { absoluteUrl, localizedPath } from "@/lib/seo";

/**
 * Só páginas institucionais entram no índice. O mercado e os respetivos
 * detalhes/perfis exigem sessão.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];

  for (const locale of routing.locales) {
    entries.push({
      url: absoluteUrl(localizedPath(locale)),
      changeFrequency: "weekly",
      priority: 1,
    });
    const publicPaths =
      locale === "pt"
        ? ["/help", "/legal/privacidade", "/legal/termos"]
        : ["/help", "/legal/privacy", "/legal/terms"];

    for (const path of publicPaths) {
      entries.push({
        url: absoluteUrl(localizedPath(locale, path)),
        changeFrequency: "monthly",
        priority: 0.4,
      });
    }
  }

  return entries;
}
