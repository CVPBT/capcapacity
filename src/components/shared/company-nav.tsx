"use client";

import { cn } from "cn";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

const items = [
  { href: "/company", key: "overview" },
  { href: "/company/publish", key: "publish" },
  { href: "/company/profile", key: "profile" },
  { href: "/company/team", key: "team" },
  { href: "/company/offers", key: "offers" },
  { href: "/company/needs", key: "needs" },
] as const;

function CompanyNav() {
  const t = useTranslations("Company");
  const pathname = usePathname();

  return (
    <nav
      aria-label={t("navLabel")}
      className="flex flex-wrap items-center gap-1 border-b border-border pb-3"
    >
      {items.map((item) => {
        const active =
          item.href === "/company"
            ? pathname === "/company"
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-surface-subtle hover:text-foreground",
            )}
          >
            {t(item.key)}
          </Link>
        );
      })}
    </nav>
  );
}

export { CompanyNav };
