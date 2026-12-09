"use client";

import { cn } from "cn";
import {
  Building2,
  FileText,
  Handshake,
  LayoutDashboard,
  Star,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

const items = [
  { href: "/company", key: "overview", icon: LayoutDashboard },
  { href: "/company/publications", key: "publications", icon: FileText },
  { href: "/company/deals", key: "deals", icon: Handshake },
  { href: "/company/reputation", key: "reputation", icon: Star },
  { href: "/company/profile", key: "profile", icon: Building2 },
  { href: "/company/team", key: "team", icon: Users },
] as const;

function CompanyNav() {
  const t = useTranslations("Company");
  const pathname = usePathname();

  return (
    <nav
      aria-label={t("navLabel")}
      className="min-w-0 border-b border-border pb-3 lg:border-b-0 lg:pb-0"
    >
      <p className="mb-3 hidden px-3 text-[0.6875rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase lg:block">
        {t("title")}
      </p>
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-col lg:items-stretch lg:gap-1.5 lg:overflow-visible">
        {items.map((item) => {
          const active =
            item.href === "/company"
              ? pathname === "/company"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex min-h-10 shrink-0 items-center gap-2.5 rounded-md px-3 text-sm font-medium transition-[color,background-color,box-shadow] duration-150 after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:duration-150 after:content-[''] hover:text-foreground hover:after:scale-x-100 focus-visible:text-foreground focus-visible:after:scale-x-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/35 lg:w-full lg:after:hidden",
                active
                  ? "bg-primary/[0.07] text-foreground shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_14%,transparent)] after:scale-x-100 lg:bg-primary/[0.08]"
                  : "text-muted-foreground hover:bg-surface-subtle/80",
              )}
            >
              <Icon
                aria-hidden="true"
                className={cn(
                  "size-4 shrink-0 transition-colors duration-150",
                  active
                    ? "text-primary"
                    : "text-muted-foreground/80 group-hover:text-foreground",
                )}
                strokeWidth={1.75}
              />
              <span className="truncate">{t(item.key)}</span>
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-1/2 left-0 hidden h-5 w-0.5 -translate-y-1/2 rounded-full bg-primary transition-opacity duration-150 lg:block",
                  active ? "opacity-100" : "opacity-0",
                )}
              />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export { CompanyNav };
