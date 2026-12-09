"use client";

import { cn } from "cn";
import { Check, ChevronDown, Globe } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

export default function LocaleSwitcher({
  className,
  side = "bottom",
}: {
  className?: string;
  side?: "bottom" | "top";
}) {
  const t = useTranslations("LocaleSwitcher");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [switching, startSwitching] = useTransition();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`${t(locale)} (${locale.toUpperCase()})`}
        title={t("label")}
        onClick={() => setOpen((value) => !value)}
        disabled={switching}
        aria-busy={switching || undefined}
        className={cn(
          "inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-md px-2.5 transition-colors disabled:cursor-wait disabled:opacity-70",
          open
            ? "bg-surface-subtle text-foreground"
            : "text-muted-foreground hover:bg-surface-subtle hover:text-foreground",
        )}
      >
        <Globe
          aria-hidden="true"
          className="size-3.5 shrink-0"
          strokeWidth={1.75}
        />
        <span className="text-sm font-medium tracking-normal uppercase">
          {switching ? "…" : locale}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-3.5 shrink-0 transition-transform duration-200",
            open && "rotate-180",
          )}
          strokeWidth={1.75}
        />
      </button>

      {open ? (
        <div
          id={menuId}
          className={cn(
            "absolute right-0 z-50 w-44 rounded-xl border border-border bg-surface p-1.5 shadow-panel transition-[opacity,transform] duration-150 ease-out starting:scale-[0.98] starting:opacity-0",
            side === "top"
              ? "bottom-[calc(100%+0.5rem)] origin-bottom-right starting:translate-y-1"
              : "top-[calc(100%+0.5rem)] origin-top-right starting:-translate-y-1",
          )}
        >
          {routing.locales.map((loc) => {
            const isActive = loc === locale;

            return (
              <Link
                key={loc}
                href={pathname}
                locale={loc}
                hrefLang={loc}
                lang={loc}
                aria-current={isActive ? "page" : undefined}
                onClick={(event) => {
                  if (isActive) {
                    setOpen(false);
                    return;
                  }

                  event.preventDefault();
                  setOpen(false);
                  startSwitching(() => {
                    router.push(pathname, { locale: loc });
                  });
                }}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2 py-2 text-sm transition-colors hover:bg-surface-subtle",
                  isActive
                    ? "font-medium text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span className="grid size-4 shrink-0 place-items-center">
                  {isActive ? (
                    <Check
                      aria-hidden="true"
                      className="size-3.5 text-primary"
                      strokeWidth={2}
                    />
                  ) : null}
                </span>
                <span>{t(loc)}</span>
                <span className="ml-auto font-mono text-[0.625rem] font-medium tracking-[0.1em] text-muted-foreground/60 uppercase">
                  {loc}
                </span>
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
