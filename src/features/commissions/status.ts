export const DEAL_REPORT_STATUSES = [
  "REPORTED",
  "CONFIRMED",
  "DISPUTED",
  "CANCELLED",
] as const;

export const DEAL_REPORT_INVOICE_STATUSES = [
  "PENDING",
  "INVOICED",
  "PAID",
  "WAIVED",
] as const;

export type DealReportStatusValue = (typeof DEAL_REPORT_STATUSES)[number];
export type DealReportInvoiceStatusValue =
  (typeof DEAL_REPORT_INVOICE_STATUSES)[number];

export const DEAL_REPORT_STATUS_VARIANTS = {
  REPORTED: "warning",
  CONFIRMED: "success",
  DISPUTED: "danger",
  CANCELLED: "neutral",
} as const;

export const DEAL_REPORT_INVOICE_VARIANTS = {
  PENDING: "neutral",
  INVOICED: "outline",
  PAID: "success",
  WAIVED: "neutral",
} as const;

export function isDealReportStatus(
  value: string | undefined,
): value is DealReportStatusValue {
  return (
    typeof value === "string" &&
    (DEAL_REPORT_STATUSES as readonly string[]).includes(value)
  );
}

export function isDealReportInvoiceStatus(
  value: string | undefined,
): value is DealReportInvoiceStatusValue {
  return (
    typeof value === "string" &&
    (DEAL_REPORT_INVOICE_STATUSES as readonly string[]).includes(value)
  );
}
