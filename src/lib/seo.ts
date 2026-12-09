import type { Metadata } from "next";
import { routing } from "@/i18n/routing";

const DEFAULT_SITE_URL = "http://localhost:3000";

export const DEFAULT_OG_IMAGE = {
  url: "/images/cnc-machining.webp",
  width: 1600,
  height: 817,
  alt: "CapCapacity — capacidade industrial partilhada",
};

const OG_LOCALES: Record<string, string> = {
  pt: "pt_PT",
  en: "en_GB",
};

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? DEFAULT_SITE_URL).replace(
    /\/+$/,
    "",
  );
}

/** URL do site institucional público, separado da app. */
export function publicSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3001").replace(
    /\/+$/,
    "",
  );
}

export function absoluteUrl(path: string): string {
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Caminho localizado, sem barra final (exceto a raiz do locale). */
export function localizedPath(locale: string, path = ""): string {
  const normalized = path === "/" ? "" : path;
  const suffix = normalized
    ? normalized.startsWith("/")
      ? normalized
      : `/${normalized}`
    : "";

  return `/${locale}${suffix}`;
}

export function localeAlternates(
  locale: string,
  path: string,
): NonNullable<Metadata["alternates"]> {
  const languages = Object.fromEntries(
    routing.locales.map((item) => [
      item,
      absoluteUrl(localizedPath(item, path)),
    ]),
  );

  return {
    canonical: absoluteUrl(localizedPath(locale, path)),
    languages: {
      ...languages,
      "x-default": absoluteUrl(localizedPath(routing.defaultLocale, path)),
    },
  };
}

export function truncateDescription(
  value: string | null | undefined,
  fallback: string,
  maxLength = 160,
): string {
  const normalized = value?.replace(/\s+/g, " ").trim();

  if (!normalized) {
    return fallback;
  }

  if (normalized.length <= maxLength) {
    return normalized;
  }

  const cut = normalized.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(" ");

  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function publicPageMetadata(args: {
  locale: string;
  path: string;
  title: string;
  description: string;
  type?: "website" | "article";
}): Metadata {
  const { locale, path, title, description, type = "website" } = args;
  const url = absoluteUrl(localizedPath(locale, path));

  return {
    title: title.includes("CapCapacity") ? title : `${title} · CapCapacity`,
    description,
    alternates: localeAlternates(locale, path),
    openGraph: {
      type,
      url,
      title,
      description,
      siteName: "CapCapacity",
      locale: OG_LOCALES[locale] ?? OG_LOCALES.pt,
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [DEFAULT_OG_IMAGE.url],
    },
    robots: { index: true, follow: true },
  };
}

export function noIndexMetadata(title: string): Metadata {
  return {
    title: `${title} · CapCapacity`,
    robots: { index: false, follow: false },
  };
}
