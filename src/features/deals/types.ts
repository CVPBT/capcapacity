/**
 * View models for the managed-deals flow (Phase 1).
 *
 * The server (`intro.*` / `deal.*`) is the only source of these objects:
 * enums arrive in UPPERCASE, money as Decimal strings and dates as `Date`.
 * The adapters in `presenters.ts` normalize them for the UI.
 *
 * Contact details are intentionally absent from every list model. They are
 * only filled by `intro.get` / `deal.get` after both companies accept the
 * terms; hiding a field in React would not be authorization.
 */

export type MatchIntroductionStatus =
  | "REQUESTED"
  | "ACCEPTED"
  | "DECLINED"
  | "EXPIRED";

export type MatchIntroduction = {
  id: string;
  status: MatchIntroductionStatus;
  direction: "outgoing" | "incoming";
  dealId: string | null;
};

export type IntroductionStatus =
  | "requested"
  | "accepted"
  | "declined"
  | "expired"
  | "cancelled";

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
  | "terms_accepted_by_party"
  | "contact_revealed"
  | "deal_created"
  | "deal_status_changed"
  | "milestone_funded"
  | "milestone_status_changed"
  | "milestone_submitted"
  | "milestone_accepted"
  | "milestone_released"
  | "payment_received"
  | "payment_released"
  | "deal_delivered"
  | "deal_completed"
  | "deal_cancelled"
  | "dispute_opened"
  | "commission_invoiced"
  | "review_published"
  | "review_created";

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
  city: string | null;
  region: string | null;
};

/**
 * Perfil mínimo de uma empresa antes de a identidade ser revelada. Apenas
 * país e certificações; nunca nome, slug, website, descrição, localização,
 * setor, dimensão, antiguidade ou reputação.
 */
export type BlindCompanyProfile = {
  /** ISO 3166-1 alpha-2 code (e.g. "PT"); null when unknown. */
  country: string | null;
  certifications: string[];
};

export type UserSummary = {
  id: string;
  name: string;
};

/** Contact payload returned only by `intro.get`/`deal.get` after reveal. */
export type ContactDetails = {
  name: string | null;
  email: string | null;
  phone: string | null;
};

/** Organization-level contract of one side of an introduction. */
export type OrganizationContractSummary = {
  termsVersion: string;
  acceptedAt: string;
};

export type ListingSummary = {
  kind: ListingKind;
  id: string;
  title: string;
  /** False when the listing was archived or paused after the request. */
  active: boolean;
};

/**
 * Listing of the company that requested the introduction. The title is null
 * for a pending request received by the other side; the full proposal is
 * analyzed on the matching screen instead.
 */
export type RequesterListing = {
  kind: ListingKind;
  id: string;
  title: string | null;
  active: boolean;
};

export type IntroductionReportStatus =
  | "reported"
  | "confirmed"
  | "disputed"
  | "cancelled";

export type IntroductionReportInvoiceStatus =
  | "pending"
  | "invoiced"
  | "paid"
  | "waived";

/** Compact state of the closed-deal report attached to an introduction. */
export type IntroductionReport = {
  id: string;
  status: IntroductionReportStatus;
  amount: number;
  currency: string;
  commissionAmount: number;
  confirmedAt: string | null;
  invoiceStatus: IntroductionReportInvoiceStatus;
  reporterOrganizationId: string;
  createdAt: string;
};

export type CommissionPolicy = {
  /** Snapshot of the rate applied when the terms were accepted (0.05 = 5%). */
  rate: number;
  minimum: number;
  maximum: number;
  nonCircumventionMonths: number;
};

/** Terms fetched from `intro.terms` plus the platform policy for display. */
export type DealTerms = {
  version: string;
  policy: CommissionPolicy;
};

/** Server action result used by the match CTA to load the terms server-side. */
export type ManagedDealsContext = {
  enabled: boolean;
  terms: DealTerms | null;
};

/**
 * Listing and company that a new introduction request is addressed to.
 * Deliberately has no contact: the request dialog does not need it and the
 * server will not reveal it before both acceptances.
 */
export type IntroRequestTarget = {
  listing: ListingSummary;
  organization: OrganizationSummary;
};

export type Introduction = {
  id: string;
  offerId: string | null;
  needId: string | null;
  /** Hydrated target listing used for the title, kind and link context. */
  listing: ListingSummary | null;
  /**
   * Listing of the company that sent the request. The title is withheld from
   * the recipient until acceptance; use `matchPath` for the full proposal.
   */
  requesterListing: RequesterListing | null;
  /** Matching screen path when both listings are active. */
  matchPath: string | null;
  /** Closed-deal report, when the company already communicated the outcome. */
  report: IntroductionReport | null;
  fromOrganization: OrganizationSummary;
  toOrganization: OrganizationSummary;
  requestedBy: UserSummary | null;
  /** Null until the introduction is accepted. */
  message: string | null;
  /** True when the server withheld a message until acceptance. */
  messageHidden: boolean;
  status: IntroductionStatus;
  /** Legacy per-request signature fields (kept for historical rows only). */
  fromTermsAcceptedAt: string | null;
  toTermsAcceptedAt: string | null;
  /** Per-request reminder confirmation; not a contract signature. */
  termsAcknowledgedAt: string | null;
  termsAcknowledgedByUserId: string | null;
  /** Organization-level contracts, signed once per company. */
  fromOrganizationContract: OrganizationContractSummary | null;
  toOrganizationContract: OrganizationContractSummary | null;
  contactRevealedAt: string | null;
  /** Only populated from `intro.get` after the reveal. */
  contact: ContactDetails | null;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  /** Direction from the point of view of the signed-in company. */
  direction: IntroductionDirection;
  /**
   * Blind counterpart profile for received requests that are not accepted.
   * Null when the real identity is already known (sent or accepted).
   */
  counterpartBlind: BlindCompanyProfile | null;
  /** Set once an accepted introduction has a deal room. */
  dealId: string | null;
  /** True when the viewer's organization already left feedback. */
  viewerFeedbackSubmitted: boolean;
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
  updatedAt: string;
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
    amount?: string;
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
  termsVersion: string | null;
  buyerTermsAcceptedAt: string | null;
  supplierTermsAcceptedAt: string | null;
  termsAcceptedAt: string | null;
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
  counterpartOrganization: OrganizationSummary;
  /** Only populated by `deal.get` after the introduction reveals contacts. */
  contact: ContactDetails | null;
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
