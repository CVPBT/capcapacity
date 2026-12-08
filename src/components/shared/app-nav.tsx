"use client";

import { cn } from "cn";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

function AppNav({ isAdmin = false }: { isAdmin?: boolean }) {
  const t = useTranslations("Nav");
  const pathname = usePathname();
  const items = [
    { href: "/company", key: "company" },
    { href: "/matches", key: "matches" },
    { href: "/market", key: "market" },
    ...(isAdmin ? [{ href: "/admin", key: "admin" } as const] : []),
  ] as const;

  return (
    <nav
      aria-label={t("mainNav")}
      className="-mx-5 flex items-center gap-1 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
    >
      {items.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative shrink-0 px-3 py-2 text-sm font-medium transition-colors after:absolute after:inset-x-3 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:content-[''] hover:text-foreground hover:after:scale-x-100 focus-visible:text-foreground focus-visible:after:scale-x-100",
              active
                ? "text-foreground after:scale-x-100"
                : "text-muted-foreground",
            )}
          >
            {t(item.key)}
          </Link>
        );
      })}
    </nav>
  );
}

export { AppNav };
