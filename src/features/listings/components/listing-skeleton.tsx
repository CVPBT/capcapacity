import { Skeleton } from "@/components/ui/skeleton";

function ListingSkeleton({ count = 4 }: { count?: number }) {
  const rows = Array.from({ length: count }, (_, index) => index);

  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      {rows.map((row) => (
        <div
          key={row}
          className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-4 w-16 rounded-sm" />
          </div>

          <Skeleton className="mt-4 h-6 w-2/3 max-w-sm" />

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Skeleton className="h-[3.25rem] w-full rounded-lg" />
            <Skeleton className="h-[3.25rem] w-full rounded-lg" />
            <Skeleton className="h-[3.25rem] w-full rounded-lg" />
          </div>

          <div className="mt-4 flex items-center justify-between gap-4 border-t border-border pt-4">
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-9 w-28" />
          </div>
        </div>
      ))}
    </div>
  );
}

export { ListingSkeleton };
