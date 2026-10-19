import { cn } from "cn";
import { ChevronDown } from "lucide-react";
import type * as React from "react";

type SelectProps = React.ComponentProps<"select"> & {
  containerClassName?: string;
  selectSize?: "default" | "sm";
};

function Select({
  className,
  containerClassName,
  selectSize = "default",
  children,
  ...props
}: SelectProps) {
  return (
    <div className={cn("relative w-full", containerClassName)}>
      <select
        data-slot="select"
        className={cn(
          "w-full appearance-none rounded-md border border-input bg-surface text-foreground shadow-xs transition-[border-color,box-shadow,background-color] outline-none hover:border-border-strong focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-60 aria-invalid:border-danger aria-invalid:ring-[3px] aria-invalid:ring-danger/20",
          selectSize === "sm"
            ? "h-8 pr-8 pl-2.5 text-xs"
            : "h-10 pr-9 pl-3 text-sm",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground",
          selectSize === "sm" ? "right-2.5 size-3.5" : "right-3 size-4",
        )}
        strokeWidth={1.75}
      />
    </div>
  );
}

export { Select };
