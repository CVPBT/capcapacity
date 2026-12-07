/**
 * View models for the managed-deals flow (Phase 1).
 *
 * These types mirror `docs/23-deals-fase-1.md` but are shaped for the UI:
 * organizations are hydrated, dates are ISO strings and every list the deal
 * room needs is already nested. The tRPC layer will be responsible for
 * producing these objects; nothing here talks to the server.
 */

export type IntroductionStatus =
  | "requested"
  | "accepted"
  | "declined"
  | "expired";

export type IntroductionDirection = "inbox" | "outbox";

export type DealStatus =
  | "draft"
  | "terms_accepted"
  | "in_progress"
  | "delivered"
  | "accepted"
  | "completed"
  | "cancelled"
  | "disputed";

export type MilestoneStatus =
  | "pending"
  | "funded"
  | "submitted"
  | "accepted"
  | "released"
  | "disputed";

export type DealViewerRole = "buyer" | "supplier";

export type PaymentStatus =
  | "awaiting_funding"
  | "partially_funded"
  | "fully_funded"
  | "released";

export type DealEventType =
  | "introduction_requested"
  | "introduction_accepted"
  | "terms_accepted"
  | "deal_created"
  | "milestone_funded"
  | "milestone_submitted"
  | "milestone_accepted"
  | "milestone_released"
  | "payment_received"
  | "payment_released"
  | "deal_delivered"
  | "deal_completed"
  | "deal_cancelled"
  | "dispute_opened"
  | "review_published";

export type DealDocumentKind =
  | "proposal"
  | "purchase_order"
  | "invoice"
  | "other";

export type ListingKind = "offer" | "need";

export type OrganizationSummary = {
  id: string;
  name: string;
  slug: string;
  location: string | null;
};

export type UserSummary = {
  id: string;
  name: string;
};

export type ContactDetails = {
  name: string;
  email: string;
  phone: string | null;
};

export type ListingSummary = {
  kind: ListingKind;
  id: string;
  title: string;
};

export type CommissionPolicy = {
  /** Snapshot of the rate applied when the terms were accepted (0.05 = 5%). */
  rate: number;
  minimum: number;
  maximum: number;
  nonCircumventionMonths: number;
};

/** Listing and company that a new introduction request is addressed to. */
export type IntroRequestTarget = {
  listing: ListingSummary;
  organization: OrganizationSummary;
  contact: ContactDetails;
};

export type Introduction = {
  id: string;
  offerId: string | null;
  needId: string | null;
  /** Hydrated listing used for the title, kind and link context. */
  listing: ListingSummary;
  fromOrganization: OrganizationSummary;
  toOrganization: OrganizationSummary;
  requestedBy: UserSummary | null;
  message: string | null;
  status: IntroductionStatus;
  fromTermsAcceptedAt: string | null;
  toTermsAcceptedAt: string | null;
  contactRevealedAt: string | null;
  /** Contact details stay in the payload but only render once revealed. */
  contact: ContactDetails;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  /** Direction from the point of view of the signed-in company. */
  direction: IntroductionDirection;
  /** Set once an accepted introduction has a deal room. */
  dealId: string | null;
};

export type Milestone = {
  id: string;
  dealId: string;
  title: string;
  amount: number;
  dueDate: string | null;
  acceptanceCriteria: string | null;
  status: MilestoneStatus;
  sortOrder: number;
};

export type DealEvent = {
  id: string;
  dealId: string;
  type: DealEventType;
  actorOrganizationId: string | null;
  actorOrganizationName: string | null;
  actorRole: DealViewerRole | "system" | null;
  payload: {
    milestoneTitle?: string;
    note?: string;
    rating?: number;
  } | null;
  createdAt: string;
};

export type ReviewReply = {
  authorOrganization: OrganizationSummary;
  comment: string;
  publishedAt: string;
};

export type Review = {
  id: string;
  dealId: string;
  authorOrganization: OrganizationSummary;
  subjectOrganization: OrganizationSummary;
  /** Role of the author in the transaction. */
  role: DealViewerRole;
  rating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  publishedAt: string;
  reply: ReviewReply | null;
};

export type DealDocument = {
  id: string;
  name: string;
  kind: DealDocumentKind;
  addedAt: string;
};

export type DealPayment = {
  status: PaymentStatus;
  fundedAmount: number;
  releasedAmount: number;
  method: "manual_escrow";
  lastUpdatedAt: string | null;
};

/**
 * Core deal record. The header, commission summary and terms use only these
 * fields, so a list view can share the same type as the room.
 */
export type Deal = {
  id: string;
  introductionId: string;
  buyerOrganization: OrganizationSummary;
  supplierOrganization: OrganizationSummary;
  viewerRole: DealViewerRole;
  title: string;
  scope: string | null;
  currency: string;
  amount: number;
  commissionRate: number;
  commissionAmount: number;
  status: DealStatus;
  createdAt: string;
  updatedAt: string;
};

export type DealDetail = Deal & {
  commissionPolicy: CommissionPolicy;
  payment: DealPayment;
  milestones: Milestone[];
  events: DealEvent[];
  reviews: Review[];
  documents: DealDocument[];
};

/** Organization on the signed-in side of the deal. */
export function viewerOrganization(deal: Deal): OrganizationSummary {
  return deal.viewerRole === "buyer"
    ? deal.buyerOrganization
    : deal.supplierOrganization;
}

/** Organization on the other side of the deal. */
export function counterpartOrganization(deal: Deal): OrganizationSummary {
  return deal.viewerRole === "buyer"
    ? deal.supplierOrganization
    : deal.buyerOrganization;
}
