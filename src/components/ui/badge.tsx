import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type * as React from "react";

const badgeVariants = cva(
  "inline-flex w-fit items-center gap-1.5 rounded-sm border px-2 py-0.5 text-label whitespace-nowrap",
  {
    variants: {
      variant: {
        neutral: "border-border bg-surface-subtle text-muted-foreground",
        outline: "border-border-strong bg-transparent text-foreground",
        success: "border-success/20 bg-success-subtle text-success",
        warning: "border-warning/20 bg-warning-subtle text-warning",
        danger: "border-danger/20 bg-danger-subtle text-danger",
        accent: "border-accent/40 bg-accent text-accent-foreground",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
