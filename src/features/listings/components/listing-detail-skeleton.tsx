import { Skeleton } from "@/components/ui/skeleton";

/**
 * Placeholder com a forma de `ListingDetail`: breadcrumb, cartão do anúncio,
 * painéis de reputação e atributos, e o painel de contacto à direita.
 */
function ListingDetailSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <Skeleton className="h-4 w-20" />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-10">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
            <div className="border-b border-primary/20 bg-primary-muted/50 px-5 py-3.5 sm:px-7">
              <div className="flex items-center gap-3">
                <Skeleton className="size-8 shrink-0 rounded-md" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-44 max-w-full" />
                  <Skeleton className="h-3 w-64 max-w-full" />
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-4 p-5 sm:p-7">
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-10 w-3/4 max-w-md" />
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-full max-w-2xl" />
                <Skeleton className="h-4 w-2/3 max-w-xl" />
              </div>
              <div className="flex flex-wrap gap-4">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-4 w-28" />
              </div>
              <div className="flex items-center gap-3 border-t border-border pt-4">
                <Skeleton className="size-9 shrink-0 rounded-md" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <Skeleton className="h-4 w-48 max-w-full" />
                  <Skeleton className="h-3 w-32 max-w-full" />
                </div>
              </div>
            </div>
          </div>

          <Skeleton className="h-52 w-full rounded-xl lg:hidden" />
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>

        <div className="hidden lg:block">
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export { ListingDetailSkeleton };
