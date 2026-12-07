import {
  paymentFromMilestones,
  toDealEvent,
  toDealStatus,
  toMilestone,
  toMilestoneStatus,
  toOrganizationSummary,
} from "@/features/deals/presenters";
import type {
  DealEvent,
  DealPayment,
  DealStatus,
  Milestone,
  MilestoneStatus,
  OrganizationSummary,
} from "@/features/deals/types";
import type {
  CommissionInvoiceDto,
  DealDetailDto,
  DealSummaryDto,
} from "@/server/modules/deals/deal";
import { type MilestoneSummary, summarizeMilestones } from "./summary";

type DateLike = Date | string;

export type AdminDealSummary = {
  id: string;
  title: string;
  status: DealStatus;
  currency: string;
  amount: number;
  commissionRate: number;
  commissionAmount: number;
  buyerOrganization: OrganizationSummary;
  supplierOrganization: OrganizationSummary;
  milestones: MilestoneSummary;
  termsVersion: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminCommissionInvoice = {
  id: string;
  number: string;
  amount: number;
  currency: string;
  status: string;
  issuedAt: string | null;
  paidAt: string | null;
};

export type AdminDealDetail = AdminDealSummary & {
  scope: string | null;
  buyerTermsAcceptedAt: string | null;
  supplierTermsAcceptedAt: string | null;
  termsAcceptedAt: string | null;
  acceptedAt: string | null;
  completedAt: string | null;
  milestones: MilestoneSummary & { items: Milestone[] };
  payment: DealPayment;
  events: DealEvent[];
  commissionInvoices: AdminCommissionInvoice[];
};

function asNumber(value: string | number): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function iso(value: DateLike | null): string | null {
  if (value === null) {
    return null;
  }

  return value instanceof Date ? value.toISOString() : value;
}

function statusCounts(
  counts: DealSummaryDto["milestonesByStatus"],
): Partial<Record<MilestoneStatus, number>> {
  const result: Partial<Record<MilestoneStatus, number>> = {};

  for (const [status, count] of Object.entries(counts)) {
    result[
      toMilestoneStatus(status as Parameters<typeof toMilestoneStatus>[0])
    ] = count;
  }

  return result;
}

export function toAdminDealSummary(dto: DealSummaryDto): AdminDealSummary {
  return {
    id: dto.id,
    title: dto.title,
    status: toDealStatus(dto.status),
    currency: dto.currency,
    amount: asNumber(dto.amount),
    commissionRate: asNumber(dto.commissionRate),
    commissionAmount: asNumber(dto.commissionAmount),
    buyerOrganization: toOrganizationSummary(dto.buyerOrganization),
    supplierOrganization: toOrganizationSummary(dto.supplierOrganization),
    milestones: summarizeMilestones(statusCounts(dto.milestonesByStatus)),
    termsVersion: dto.termsVersion,
    createdAt: iso(dto.createdAt) ?? "",
    updatedAt: iso(dto.updatedAt) ?? "",
  };
}

function invoiceToAdmin(invoice: CommissionInvoiceDto): AdminCommissionInvoice {
  return {
    id: invoice.id,
    number: invoice.number,
    amount: asNumber(invoice.amount),
    currency: invoice.currency,
    status: invoice.status,
    issuedAt: iso(invoice.issuedAt),
    paidAt: iso(invoice.paidAt),
  };
}

export function toAdminDealDetail(dto: DealDetailDto): AdminDealDetail {
  const milestones = dto.milestones.map(toMilestone);
  const amount = asNumber(dto.amount);
  const summary = toAdminDealSummary(dto);

  return {
    ...summary,
    scope: dto.scope,
    buyerTermsAcceptedAt: iso(dto.buyerTermsAcceptedAt),
    supplierTermsAcceptedAt: iso(dto.supplierTermsAcceptedAt),
    termsAcceptedAt: iso(dto.termsAcceptedAt),
    acceptedAt: iso(dto.acceptedAt),
    completedAt: iso(dto.completedAt),
    milestones: {
      ...summarizeMilestones(statusCounts(dto.milestonesByStatus)),
      items: milestones,
    },
    payment: paymentFromMilestones(milestones, amount),
    events: dto.events.map((event) =>
      toDealEvent({
        dto: event,
        dealId: dto.id,
        buyerOrganization: dto.buyerOrganization,
        supplierOrganization: dto.supplierOrganization,
        milestones,
      }),
    ),
    commissionInvoices: dto.commissionInvoices.map(invoiceToAdmin),
  };
}
