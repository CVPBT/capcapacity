import { Check, CircleAlert, CircleHelp, CircleX } from "lucide-react";
import type { MatchFactor } from "../types";

function FactorStatusIcon({ status }: { status: MatchFactor["status"] }) {
  switch (status) {
    case "match":
      return <Check aria-hidden="true" className="size-3.5 shrink-0" />;
    case "partial":
      return <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />;
    case "mismatch":
      return <CircleX aria-hidden="true" className="size-3.5 shrink-0" />;
    default:
      return <CircleHelp aria-hidden="true" className="size-3.5 shrink-0" />;
  }
}

function statusVariant(status: MatchFactor["status"]) {
  switch (status) {
    case "match":
      return "success" as const;
    case "partial":
      return "warning" as const;
    case "mismatch":
      return "danger" as const;
    default:
      return "neutral" as const;
  }
}

function factorStatusTone(status: MatchFactor["status"]) {
  switch (status) {
    case "match":
      return "bg-success-subtle text-success";
    case "partial":
      return "bg-warning-subtle text-warning";
    case "mismatch":
      return "bg-danger-subtle text-danger";
    default:
      return "bg-surface-subtle text-muted-foreground";
  }
}

function factorStatusBar(status: MatchFactor["status"]) {
  switch (status) {
    case "match":
      return "bg-success";
    case "partial":
      return "bg-warning";
    case "mismatch":
      return "bg-danger";
    default:
      return "bg-border-strong";
  }
}

function factorStatusLine(status: MatchFactor["status"]) {
  switch (status) {
    case "match":
      return "bg-success/50";
    case "partial":
      return "bg-warning/50";
    case "mismatch":
      return "bg-danger/50";
    default:
      return "bg-border-strong";
  }
}

export {
  FactorStatusIcon,
  factorStatusBar,
  factorStatusLine,
  factorStatusTone,
  statusVariant,
};
