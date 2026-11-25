import { cn } from "cn";
import { FilePlus2, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import ArchiveButton from "@/features/listings/components/archive-button";
import { ListingQuota } from "@/features/listings/components/listing-quota";
import { ListingSkeleton } from "@/features/listings/components/listing-skeleton";
import { ListingStatusBadge } from "@/features/listings/components/listing-status-badge";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";
import { FREE_PLAN_LIMITS } from "@/server/modules/billing/limits";

const statusRail: Record<string, string> = {
  ACTIVE: "bg-accent",
  PAUSED: "bg-warning",
  DRAFT: "bg-border-strong",
  ARCHIVED: "bg-border",
};

export default function MyNeedsPage() {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<NeedsFallback />}>
        <NeedsContent />
      </Suspense>
    </div>
  );
}

async function NeedsContent() {
  const t = await getTranslations("Listings");
  const caller = await createCaller();
  const needs = await caller.need.listMine().catch(() => []);
  const used = needs.filter((need) => need.status !== "ARCHIVED").length;
  const limit = FREE_PLAN_LIMITS.listingsPerKind;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="flex min-w-0 flex-col gap-2">
          <h2 className="text-h2 text-balance">{t("myNeeds")}</h2>
          <ListingQuota
            used={used}
            limit={limit}
            label={t("quota", { used, limit })}
          />
        </div>
        <Link
          href="/company/publish"
          className={buttonVariants({ size: "sm" })}
        >
          <Plus aria-hidden="true" className="size-3.5" />
          {t("publishCta")}
        </Link>
      </header>

      {needs.length === 0 ? (
        <EmptyState
          icon={FilePlus2}
          title={t("emptyTitle")}
          description={t("empty")}
          action={
            <Link
              href="/company/publish"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {t("publishCta")}
            </Link>
          }
        />
      ) : (
        <ul className="border-t border-border">
          {needs.map((need) => (
            <li
              key={need.id}
              className="grid gap-3 border-b border-border py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1 h-7 w-0.5 shrink-0 rounded-full",
                    statusRail[need.status] ?? "bg-border",
                  )}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{need.title}</span>
                    <ListingStatusBadge status={need.status} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {need.category.name}
                  </p>
                </div>
              </div>
              {need.status === "ARCHIVED" ? (
                <span className="text-sm text-muted-foreground">
                  {t("archivedReadOnly")}
                </span>
              ) : (
                <div className="flex items-center gap-2 sm:justify-end">
                  <Link
                    href={`/company/needs/${need.id}/edit`}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    {t("edit")}
                  </Link>
                  <ArchiveButton kind="need" id={need.id} title={need.title} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function NeedsFallback() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-28" />
        </div>
        <Skeleton className="h-8 w-24" />
      </div>
      <ListingSkeleton count={3} />
    </div>
  );
}
