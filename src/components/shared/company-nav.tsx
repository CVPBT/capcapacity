"use client";

import { cn } from "cn";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

const items = [
  { href: "/company", key: "overview" },
  { href: "/company/publications", key: "publications" },
  { href: "/company/deals", key: "deals" },
  { href: "/company/reputation", key: "reputation" },
  { href: "/company/profile", key: "profile" },
  { href: "/company/team", key: "team" },
] as const;

function CompanyNav() {
  const t = useTranslations("Company");
  const pathname = usePathname();

  return (
    <nav
      aria-label={t("navLabel")}
      className="flex min-w-0 items-center gap-1 overflow-x-auto border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:sticky lg:top-24 lg:flex-col lg:items-stretch lg:overflow-visible lg:border-r lg:border-b-0 lg:pr-4"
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
              "relative flex min-h-10 shrink-0 items-center rounded-sm px-3 text-sm font-medium transition-colors after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:content-[''] hover:bg-surface-subtle hover:text-foreground hover:after:scale-x-100 focus-visible:text-foreground focus-visible:after:scale-x-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/35 lg:w-full lg:border-l-2 lg:border-r-0 lg:after:hidden",
              active
                ? "border-primary text-foreground after:scale-x-100 lg:bg-surface-subtle"
                : "border-transparent text-muted-foreground",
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
