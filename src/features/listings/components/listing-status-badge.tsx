import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

const statusKey = {
  DRAFT: "draft",
  ACTIVE: "active",
  PAUSED: "paused",
  ARCHIVED: "archived",
} as const;

const statusVariant = {
  DRAFT: "neutral",
  ACTIVE: "success",
  PAUSED: "warning",
  ARCHIVED: "outline",
} as const;

function ListingStatusBadge({ status }: { status: string }) {
  const t = useTranslations("Listings");
  const known = status in statusKey;
  const key = known ? statusKey[status as keyof typeof statusKey] : null;
  const variant = known
    ? statusVariant[status as keyof typeof statusVariant]
    : "neutral";

  return <Badge variant={variant}>{key ? t(key) : status}</Badge>;
}

export { ListingStatusBadge };
