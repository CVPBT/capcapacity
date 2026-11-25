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
      className="flex items-center gap-1 overflow-x-auto border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
              "relative shrink-0 px-3 py-2.5 text-sm font-medium transition-colors after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:content-[''] hover:text-foreground hover:after:scale-x-100 focus-visible:text-foreground focus-visible:after:scale-x-100",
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

export { CompanyNav };
