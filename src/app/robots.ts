import type { MetadataRoute } from "next";

// A app autenticada não deve ser indexada. O site institucional tem o seu
// próprio robots.txt no domínio público.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      disallow: "/",
    },
  };
}
