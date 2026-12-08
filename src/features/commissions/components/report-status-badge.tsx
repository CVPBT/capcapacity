import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type {
  DealReportInvoiceStatusValue,
  DealReportStatusValue,
} from "@/features/commissions/status";
import {
  DEAL_REPORT_INVOICE_VARIANTS,
  DEAL_REPORT_STATUS_VARIANTS,
} from "@/features/commissions/status";

function DealReportStatusBadge({ status }: { status: DealReportStatusValue }) {
  const t = useTranslations("Admin.commissions.statuses");

  return (
    <Badge variant={DEAL_REPORT_STATUS_VARIANTS[status]}>{t(status)}</Badge>
  );
}

function DealInvoiceStatusBadge({
  status,
}: {
  status: DealReportInvoiceStatusValue;
}) {
  const t = useTranslations("Admin.commissions.invoiceStatuses");

  return (
    <Badge variant={DEAL_REPORT_INVOICE_VARIANTS[status]}>{t(status)}</Badge>
  );
}

export { DealInvoiceStatusBadge, DealReportStatusBadge };
