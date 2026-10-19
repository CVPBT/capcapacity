import { Skeleton } from "@/components/ui/skeleton";

function ListingSkeleton({ count = 4 }: { count?: number }) {
  const rows = ["first", "second", "third", "fourth"].slice(0, count);

  return (
    <div className="flex flex-col" aria-hidden="true">
      {rows.map((row) => (
        <div
          key={row}
          className="flex flex-col gap-3 border-b border-border py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8"
        >
          <div className="flex w-full max-w-xl flex-col gap-2.5">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-full max-w-md" />
          </div>
          <Skeleton className="h-4 w-24 shrink-0" />
        </div>
      ))}
    </div>
  );
}

export { ListingSkeleton };
