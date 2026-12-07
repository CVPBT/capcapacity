import type {
  DealStatus,
  MilestoneStatus,
  PaymentStatus,
} from "@/features/deals/types";

/**
 * Admin-only projection of milestone counts. The list DTO does not include
 * per-milestone amounts, so the payment state is derived from statuses; the
 * detail page uses the full milestone amounts instead.
 */

export type MilestoneSummary = {
  total: number;
  funded: number;
  released: number;
  pending: number;
  submitted: number;
  accepted: number;
  disputed: number;
  paymentStatus: PaymentStatus;
};

const FUNDED_STATUSES: MilestoneStatus[] = [
  "funded",
  "submitted",
  "accepted",
  "released",
];

export function summarizeMilestones(
  counts: Partial<Record<MilestoneStatus, number>>,
): MilestoneSummary {
  const pending = counts.pending ?? 0;
  const funded = counts.funded ?? 0;
  const submitted = counts.submitted ?? 0;
  const accepted = counts.accepted ?? 0;
  const released = counts.released ?? 0;
  const disputed = counts.disputed ?? 0;
  const total = pending + funded + submitted + accepted + released + disputed;
  const received = FUNDED_STATUSES.reduce(
    (sum, status) => sum + (counts[status] ?? 0),
    0,
  );

  let paymentStatus: PaymentStatus = "awaiting_funding";

  if (total > 0 && released === total) {
    paymentStatus = "released";
  } else if (total > 0 && received === total) {
    paymentStatus = "fully_funded";
  } else if (received > 0) {
    paymentStatus = "partially_funded";
  }

  return {
    total,
    funded,
    released,
    pending,
    submitted,
    accepted,
    disputed,
    paymentStatus,
  };
}

export type PaymentAction = "received" | "released";

/**
 * The only manual transitions exposed to admins:
 * PENDING -> FUNDED (`received`) and ACCEPTED -> RELEASED (`released`).
 * Everything else belongs to the supplier/buyer milestone flow.
 */
export function nextPaymentAction(
  status: MilestoneStatus,
): PaymentAction | null {
  if (status === "pending") {
    return "received";
  }

  if (status === "accepted") {
    return "released";
  }

  return null;
}

/** Mirrors the server preconditions in `markDealPayment`. */
export function canMarkPayment(
  dealStatus: DealStatus,
  action: PaymentAction,
): boolean {
  if (dealStatus === "draft" || dealStatus === "cancelled") {
    return false;
  }

  if (dealStatus === "disputed" && action === "received") {
    return false;
  }

  return true;
}
