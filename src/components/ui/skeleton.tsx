import { cn } from "cn";
import type * as React from "react";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn(
        "animate-pulse rounded-sm bg-surface-subtle motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
