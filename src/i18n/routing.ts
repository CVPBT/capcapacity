import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  // Locales suportados (ordem: o primeiro é o default de facto, mas o default
  // explícito está abaixo).
  locales: ["pt", "en"],

  // Locale usado quando nenhum corresponde à preferência do utilizador.
  defaultLocale: "pt",

  // i18n por URL: ambos os locales aparecem sempre no caminho (`/pt/...`, `/en/...`).
  localePrefix: "always",
});

export type Locale = (typeof routing.locales)[number];
