import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

// Wrappers das APIs de navegação do Next.js que respeitam o locale
// (ex.: `Link` mantém o prefixo `/pt` ou `/en`).
export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
