import { cn } from "cn";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { DealStatus } from "@/features/deals/types";

type BadgeVariant =
  | "neutral"
  | "outline"
  | "success"
  | "warning"
  | "danger"
  | "accent";

export const DEAL_STATUS_VARIANTS: Record<DealStatus, BadgeVariant> = {
  draft: "neutral",
  terms_accepted: "outline",
  in_progress: "accent",
  delivered: "warning",
  accepted: "success",
  completed: "success",
  cancelled: "neutral",
  disputed: "danger",
};

type Props = {
  status: DealStatus;
  className?: string;
};

function DealStatusBadge({ status, className }: Props) {
  const t = useTranslations("Deals");

  return (
    <Badge
      variant={DEAL_STATUS_VARIANTS[status]}
      className={cn("text-label", className)}
    >
      {t(`status.deal.${status}`)}
    </Badge>
  );
}

export { DealStatusBadge };
