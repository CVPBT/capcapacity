import { Skeleton } from "@/components/ui/skeleton";

function ListingSkeleton({ count = 4 }: { count?: number }) {
  const rows = ["first", "second", "third", "fourth"].slice(0, count);

  return (
    <div className="border-t border-border" aria-hidden="true">
      {rows.map((row) => (
        <div
          key={row}
          className="flex flex-col gap-3 border-b border-border py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
        >
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <Skeleton className="mt-1 h-7 w-0.5 shrink-0 rounded-full" />
            <div className="flex w-full max-w-xl flex-col gap-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-8 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

export { ListingSkeleton };
