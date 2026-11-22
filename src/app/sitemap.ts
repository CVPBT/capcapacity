import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { routing } from "@/i18n/routing";
import { absoluteUrl, localizedPath } from "@/lib/seo";
import { getPrisma } from "@/server/db/client";

/**
 * Sitemap público: landing, mercado e apenas conteúdo `ACTIVE` nos dois
 * locales. Drafts, pausadas e arquivadas nunca entram.
 *
 * `connection()` mantém a geração no pedido: o build não depende de BD e o
 * sitemap reflete o catálogo atual.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();

  const db = getPrisma();
  const [offers, needs, organizations] = await Promise.all([
    db.offer.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, publishedAt: true, updatedAt: true },
      orderBy: [
        { publishedAt: { sort: "desc", nulls: "last" } },
        { id: "asc" },
      ],
    }),
    db.need.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, publishedAt: true, updatedAt: true },
      orderBy: [
        { publishedAt: { sort: "desc", nulls: "last" } },
        { id: "asc" },
      ],
    }),
    db.organization.findMany({
      where: {
        OR: [
          { offers: { some: { status: "ACTIVE" } } },
          { needs: { some: { status: "ACTIVE" } } },
        ],
      },
      select: { slug: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const entries: MetadataRoute.Sitemap = [];

  for (const locale of routing.locales) {
    entries.push({
      url: absoluteUrl(localizedPath(locale)),
      changeFrequency: "weekly",
      priority: 1,
    });
    entries.push({
      url: absoluteUrl(localizedPath(locale, "/market")),
      changeFrequency: "daily",
      priority: 0.9,
    });

    for (const offer of offers) {
      entries.push({
        url: absoluteUrl(localizedPath(locale, `/offers/${offer.id}`)),
        lastModified: offer.publishedAt ?? offer.updatedAt,
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }

    for (const need of needs) {
      entries.push({
        url: absoluteUrl(localizedPath(locale, `/needs/${need.id}`)),
        lastModified: need.publishedAt ?? need.updatedAt,
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }

    for (const organization of organizations) {
      entries.push({
        url: absoluteUrl(
          localizedPath(locale, `/companies/${organization.slug}`),
        ),
        lastModified: organization.createdAt,
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }
  }

  return entries;
}
