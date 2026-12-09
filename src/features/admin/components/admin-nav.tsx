"use client";

import { cn } from "cn";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

const items = [
  { href: "/admin", namespace: "Admin.nav", key: "overview" },
  { href: "/admin/companies", namespace: "Admin.nav", key: "companies" },
  { href: "/admin/commissions", namespace: "Admin.nav", key: "commissions" },
  { href: "/admin/feedback", namespace: "Admin.nav", key: "feedback" },
  { href: "/admin/categories", namespace: "Admin.nav", key: "categories" },
  { href: "/admin/moderation", namespace: "Admin.nav", key: "moderation" },
] as const;

function AdminNav() {
  const t = useTranslations();
  const pathname = usePathname();

  return (
    <nav
      aria-label={t("Admin.nav.label")}
      className="-mx-5 flex items-center gap-0.5 overflow-x-auto border-b border-border px-5 sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
    >
      {items.map((item) => {
        const active =
          item.href === "/admin"
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-3 text-sm font-medium transition-colors",
              active
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:border-border-strong hover:text-foreground",
            )}
          >
            <span className="truncate">
              {t(`${item.namespace}.${item.key}`)}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export { AdminNav };
