"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

/**
 * Toast global de avaliação pendente. Vive no layout autenticado para
 * aparecer em qualquer página, não apenas na área de negócios. A query é
 * protegida mas tolerante a sessões sem organização ativa (devolve 0).
 */
export function PendingFeedbackToast() {
  const t = useTranslations("Feedback");
  const [dismissedCount, setDismissedCount] = useState<number | null>(null);
  const { data: count = 0 } = trpc.feedback.pendingCount.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
  });

  useEffect(() => {
    if (count === 0) {
      setDismissedCount(null);
    }
  }, [count]);

  if (count === 0 || dismissedCount === count) {
    return null;
  }

  function dismiss() {
    setDismissedCount(count);
  }

  return (
    <aside
      role="alert"
      aria-live="assertive"
      className="fixed right-4 bottom-4 z-50 w-[calc(100%-2rem)] max-w-sm animate-in fade-in slide-in-from-bottom-3 duration-300 motion-reduce:animate-none sm:right-6 sm:bottom-6"
    >
      <div className="rounded-xl border border-warning/35 bg-warning-subtle p-4 shadow-panel">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              {t("pending.title")}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-foreground/80">
              {t("pending.body", { count })}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t("pending.dismiss")}
            onClick={dismiss}
            className="-mt-1 -mr-1 shrink-0 cursor-pointer hover:bg-surface"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </div>

        <Link
          href="/company/deals?folder=in_progress"
          onClick={dismiss}
          className={buttonVariants({
            variant: "outline",
            size: "sm",
            className: "mt-3 bg-surface",
          })}
        >
          {t("pending.popupCta")}
        </Link>
      </div>
    </aside>
  );
}
