import { cn } from "cn";
import { CircleAlert, Info } from "lucide-react";
import type * as React from "react";

type AlertProps = React.ComponentProps<"div"> & {
  variant?: "danger" | "info";
  title?: string;
  action?: React.ReactNode;
};

function Alert({
  className,
  variant = "danger",
  title,
  action,
  children,
  ...props
}: AlertProps) {
  const Icon = variant === "danger" ? CircleAlert : Info;

  return (
    <div
      role="alert"
      data-slot="alert"
      className={cn(
        "flex flex-col gap-3 rounded-md border p-4 text-sm sm:flex-row sm:items-center sm:justify-between",
        variant === "danger"
          ? "border-danger/25 bg-danger-subtle text-danger"
          : "border-border bg-surface-subtle text-foreground",
        className,
      )}
      {...props}
    >
      <div className="flex items-start gap-3">
        <Icon
          aria-hidden="true"
          className={cn(
            "mt-0.5 size-4 shrink-0",
            variant === "danger" ? "text-danger" : "text-primary",
          )}
          strokeWidth={1.75}
        />
        <div className="flex flex-col gap-0.5">
          {title ? <p className="font-medium">{title}</p> : null}
          {children ? <div className="opacity-90">{children}</div> : null}
        </div>
      </div>
      {action ? <div className="shrink-0 pl-7 sm:pl-0">{action}</div> : null}
    </div>
  );
}

export { Alert };
