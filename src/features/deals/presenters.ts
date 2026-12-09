import type {
  BlindCompanyProfile,
  CommissionPolicy,
  ContactDetails,
  DealDetail,
  DealEvent,
  DealEventType,
  DealStatus,
  Introduction,
  IntroductionReport,
  IntroductionReportInvoiceStatus,
  IntroductionReportStatus,
  IntroductionStatus,
  ListingSummary,
  Milestone,
  MilestoneStatus,
  OrganizationSummary,
  RequesterListing,
  Review,
  ReviewReply,
} from "./types";

/**
 * Adapters from the hardened tRPC DTOs to the UI view models.
 *
 * They are pure functions so the same projection runs on the server page and
 * after client mutations. They never invent contact details: `contact` is
 * only mapped when the server actually included it in `intro.get`/`deal.get`.
 */

type DateLike = Date | string;

type ServerOrganization = {
  id: string;
  name: string;
  slug: string;
};

export type ServerBlindCompanyProfile = {
  /** ISO 3166-1 alpha-2 code; never the city or region. */
  country: string | null;
  certifications: string[];
};

export type ServerIntroductionListing = {
  id: string;
  title: string | null;
  kind: "offer" | "need";
  status: string;
};

export type ServerIntroductionReport = {
  id: string;
  status: "REPORTED" | "CONFIRMED" | "DISPUTED" | "CANCELLED";
  amount: string;
  currency: string;
  commissionAmount: string;
  confirmedAt: DateLike | null;
  invoiceStatus: "PENDING" | "INVOICED" | "PAID" | "WAIVED";
  reporterOrganizationId: string;
  createdAt: DateLike;
};

export type ServerIntroduction = {
  id: string;
  direction: "inbox" | "outbox";
  status: "REQUESTED" | "ACCEPTED" | "DECLINED" | "EXPIRED" | "CANCELLED";
  message: string | null;
  messageHidden: boolean;
  offer: { id: string; title: string; status: string } | null;
  need: { id: string; title: string; status: string } | null;
  requesterListing?: ServerIntroductionListing | null;
  matchPath?: string | null;
  dealId: string | null;
  report?: ServerIntroductionReport | null;
  viewerFeedbackSubmitted?: boolean;
  requestedByUserId: string | null;
  fromOrganization: ServerOrganization;
  toOrganization: ServerOrganization;
  counterpart: ServerOrganization;
  counterpartBlind?: ServerBlindCompanyProfile | null;
  fromTermsAcceptedAt: DateLike | null;
  toTermsAcceptedAt: DateLike | null;
  fromTermsVersion: string | null;
  toTermsVersion: string | null;
  termsAcknowledgedAt?: DateLike | null;
  termsAcknowledgedByUserId?: string | null;
  fromOrganizationContract?: {
    termsVersion: string;
    acceptedAt: DateLike;
  } | null;
  toOrganizationContract?: {
    termsVersion: string;
    acceptedAt: DateLike;
  } | null;
  contactRevealedAt: DateLike | null;
  expiresAt: DateLike;
  createdAt: DateLike;
  updatedAt: DateLike;
  contact?: {
    name: string | null;
    email: string | null;
    phone: string | null;
  } | null;
};

export type ServerMilestone = {
  id: string;
  dealId: string;
  title: string;
  amount: string;
  dueDate: DateLike | null;
  acceptanceCriteria: string | null;
  status:
    | "PENDING"
    | "FUNDED"
    | "SUBMITTED"
    | "ACCEPTED"
    | "RELEASED"
    | "DISPUTED";
  sortOrder: number;
  createdAt: DateLike;
  updatedAt: DateLike;
};

export type ServerDealEvent = {
  id: string;
  type: string;
  actorUserId: string | null;
  actorOrganizationId: string | null;
  payload: unknown;
  createdAt: DateLike;
};

export type ServerReview = {
  id: string;
  dealId: string;
  authorOrganizationId: string;
  subjectOrganizationId: string;
  role: "BUYER" | "SUPPLIER";
  rating: number;
  comment: string | null;
  reply: string | null;
  publishedAt: DateLike;
};

export type ServerDealDetail = {
  id: string;
  introductionId: string;
  title: string;
  status:
    | "DRAFT"
    | "TERMS_ACCEPTED"
    | "IN_PROGRESS"
    | "DELIVERED"
    | "ACCEPTED"
    | "COMPLETED"
    | "CANCELLED"
    | "DISPUTED";
  currency: string;
  amount: string;
  commissionRate: string;
  commissionAmount: string;
  buyerOrganizationId: string;
  supplierOrganizationId: string;
  buyerOrganization: ServerOrganization;
  supplierOrganization: ServerOrganization;
  myRole: "buyer" | "supplier" | null;
  viewerRole: "buyer" | "supplier" | null;
  termsVersion: string | null;
  buyerTermsAcceptedAt: DateLike | null;
  supplierTermsAcceptedAt: DateLike | null;
  termsAcceptedAt: DateLike | null;
  acceptedAt: DateLike | null;
  completedAt: DateLike | null;
  createdAt: DateLike;
  updatedAt: DateLike;
  scope: string | null;
  milestones: ServerMilestone[];
  events: ServerDealEvent[];
  reviews: ServerReview[];
  commissionInvoices: unknown[];
  counterpartOrganization: ServerOrganization | null;
  contact: {
    name: string | null;
    email: string | null;
    phone: string | null;
  } | null;
};

const INTRODUCTION_STATUS: Record<
  ServerIntroduction["status"],
  IntroductionStatus
> = {
  REQUESTED: "requested",
  ACCEPTED: "accepted",
  DECLINED: "declined",
  EXPIRED: "expired",
  CANCELLED: "cancelled",
};

const DEAL_STATUS: Record<ServerDealDetail["status"], DealStatus> = {
  DRAFT: "draft",
  TERMS_ACCEPTED: "terms_accepted",
  IN_PROGRESS: "in_progress",
  DELIVERED: "delivered",
  ACCEPTED: "accepted",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  DISPUTED: "disputed",
};

const MILESTONE_STATUS: Record<ServerMilestone["status"], MilestoneStatus> = {
  PENDING: "pending",
  FUNDED: "funded",
  SUBMITTED: "submitted",
  ACCEPTED: "accepted",
  RELEASED: "released",
  DISPUTED: "disputed",
};

export function toDealStatus(status: keyof typeof DEAL_STATUS): DealStatus {
  return DEAL_STATUS[status];
}

export function toMilestoneStatus(
  status: keyof typeof MILESTONE_STATUS,
): MilestoneStatus {
  return MILESTONE_STATUS[status];
}

function iso(value: DateLike): string;
function iso(value: DateLike | null): string | null;
function iso(value: DateLike | null): string | null {
  if (value === null) {
    return null;
  }

  return value instanceof Date ? value.toISOString() : value;
}

function asNumber(value: string | number): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function toOrganizationSummary(
  organization: ServerOrganization,
  city: string | null = null,
  region: string | null = null,
): OrganizationSummary {
  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    city,
    region,
  };
}

export function toContactDetails(
  contact:
    | {
        name: string | null;
        email: string | null;
        phone: string | null;
      }
    | null
    | undefined,
): ContactDetails | null {
  if (!contact) {
    return null;
  }

  const name = contact.name?.trim() || null;
  const email = contact.email?.trim() || null;
  const phone = contact.phone?.trim() || null;

  if (!name && !email && !phone) {
    return null;
  }

  return { name, email, phone };
}

function listingOf(dto: {
  offer: { id: string; title: string; status: string } | null;
  need: { id: string; title: string; status: string } | null;
}): ListingSummary | null {
  if (dto.offer) {
    return {
      kind: "offer",
      id: dto.offer.id,
      title: dto.offer.title,
      active: dto.offer.status === "ACTIVE",
    };
  }

  if (dto.need) {
    return {
      kind: "need",
      id: dto.need.id,
      title: dto.need.title,
      active: dto.need.status === "ACTIVE",
    };
  }

  return null;
}

function requesterListingOf(
  listing: ServerIntroductionListing | null | undefined,
): RequesterListing | null {
  if (!listing) {
    return null;
  }

  return {
    kind: listing.kind,
    id: listing.id,
    title: listing.title,
    active: listing.status === "ACTIVE",
  };
}

const INTRODUCTION_REPORT_STATUS: Record<
  ServerIntroductionReport["status"],
  IntroductionReportStatus
> = {
  REPORTED: "reported",
  CONFIRMED: "confirmed",
  DISPUTED: "disputed",
  CANCELLED: "cancelled",
};

const INTRODUCTION_REPORT_INVOICE_STATUS: Record<
  ServerIntroductionReport["invoiceStatus"],
  IntroductionReportInvoiceStatus
> = {
  PENDING: "pending",
  INVOICED: "invoiced",
  PAID: "paid",
  WAIVED: "waived",
};

export function toIntroductionReport(
  report: ServerIntroductionReport | null | undefined,
): IntroductionReport | null {
  if (!report) {
    return null;
  }

  return {
    id: report.id,
    status: INTRODUCTION_REPORT_STATUS[report.status],
    amount: asNumber(report.amount),
    currency: report.currency,
    commissionAmount: asNumber(report.commissionAmount),
    confirmedAt: iso(report.confirmedAt),
    invoiceStatus: INTRODUCTION_REPORT_INVOICE_STATUS[report.invoiceStatus],
    reporterOrganizationId: report.reporterOrganizationId,
    createdAt: iso(report.createdAt),
  };
}

function toOrganizationContract(
  contract:
    | {
        termsVersion: string;
        acceptedAt: DateLike;
      }
    | null
    | undefined,
) {
  return contract
    ? {
        termsVersion: contract.termsVersion,
        acceptedAt: iso(contract.acceptedAt),
      }
    : null;
}

/**
 * Projeta o perfil cego campo a campo. Não faz spread do DTO: se o servidor
 * enviar por engano um identificador, este adaptador não o deixa chegar ao
 * cliente.
 */
export function toBlindCompanyProfile(
  profile: ServerBlindCompanyProfile | null | undefined,
): BlindCompanyProfile | null {
  if (!profile) {
    return null;
  }

  return {
    country: profile.country,
    certifications: [...profile.certifications],
  };
}

export function toIntroduction(dto: ServerIntroduction): Introduction {
  return {
    id: dto.id,
    offerId: dto.offer?.id ?? null,
    needId: dto.need?.id ?? null,
    listing: listingOf(dto),
    requesterListing: requesterListingOf(dto.requesterListing),
    matchPath: dto.matchPath ?? null,
    report: toIntroductionReport(dto.report),
    fromOrganization: toOrganizationSummary(dto.fromOrganization),
    toOrganization: toOrganizationSummary(dto.toOrganization),
    // The list DTO does not carry user names; the card omits the line.
    requestedBy: null,
    // Defensive: never surface a message the server withheld.
    message: dto.messageHidden ? null : dto.message,
    messageHidden: dto.messageHidden,
    status: INTRODUCTION_STATUS[dto.status],
    fromTermsAcceptedAt: iso(dto.fromTermsAcceptedAt),
    toTermsAcceptedAt: iso(dto.toTermsAcceptedAt),
    termsAcknowledgedAt: iso(dto.termsAcknowledgedAt ?? null),
    termsAcknowledgedByUserId: dto.termsAcknowledgedByUserId ?? null,
    fromOrganizationContract: toOrganizationContract(
      dto.fromOrganizationContract,
    ),
    toOrganizationContract: toOrganizationContract(dto.toOrganizationContract),
    contactRevealedAt: iso(dto.contactRevealedAt),
    contact: toContactDetails(dto.contact),
    expiresAt: iso(dto.expiresAt),
    createdAt: iso(dto.createdAt),
    updatedAt: iso(dto.updatedAt),
    direction: dto.direction,
    dealId: dto.dealId,
    // A contraparte fica cega até à aceitação, em qualquer direção. Um
    // cancelamento depois de aceite não volta a esconder a identidade.
    counterpartBlind:
      dto.status !== "ACCEPTED" && dto.status !== "CANCELLED"
        ? toBlindCompanyProfile(dto.counterpartBlind)
        : null,
    // Defensive: only closed contacts (accepted or cancelled) can have
    // feedback.
    viewerFeedbackSubmitted:
      (dto.status === "ACCEPTED" || dto.status === "CANCELLED") &&
      Boolean(dto.viewerFeedbackSubmitted),
  };
}

export function toMilestone(dto: ServerMilestone): Milestone {
  return {
    id: dto.id,
    dealId: dto.dealId,
    title: dto.title,
    amount: asNumber(dto.amount),
    dueDate: iso(dto.dueDate),
    acceptanceCriteria: dto.acceptanceCriteria,
    status: MILESTONE_STATUS[dto.status],
    sortOrder: dto.sortOrder,
    updatedAt: iso(dto.updatedAt),
  };
}

function payloadRecord(payload: unknown): Record<string, unknown> | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }

  return payload as Record<string, unknown>;
}

function readString(
  payload: Record<string, unknown> | null,
  key: string,
): string | undefined {
  const value = payload?.[key];
  return typeof value === "string" ? value : undefined;
}

function readNumber(
  payload: Record<string, unknown> | null,
  key: string,
): number | undefined {
  const value = payload?.[key];
  return typeof value === "number" ? value : undefined;
}

function eventType(
  type: string,
  payload: Record<string, unknown> | null,
): DealEventType {
  switch (type) {
    case "DEAL_CREATED":
      return "deal_created";
    case "TERMS_ACCEPTED":
      return "terms_accepted";
    case "TERMS_ACCEPTED_BY_PARTY":
      return "terms_accepted_by_party";
    case "CONTACT_REVEALED":
      return "contact_revealed";
    case "MILESTONE_STATUS_CHANGED":
      return "milestone_status_changed";
    case "PAYMENT_RECEIVED":
      return "payment_received";
    case "PAYMENT_RELEASED":
      return "payment_released";
    case "DEAL_STATUS_CHANGED": {
      switch (readString(payload, "to")) {
        case "DELIVERED":
          return "deal_delivered";
        case "COMPLETED":
          return "deal_completed";
        case "CANCELLED":
          return "deal_cancelled";
        case "DISPUTED":
          return "dispute_opened";
        default:
          return "deal_status_changed";
      }
    }
    case "COMMISSION_INVOICED":
      return "commission_invoiced";
    case "REVIEW_CREATED":
      return "review_created";
    default:
      return "deal_status_changed";
  }
}

export function toDealEvent(args: {
  dto: ServerDealEvent;
  dealId: string;
  buyerOrganization: ServerOrganization;
  supplierOrganization: ServerOrganization;
  milestones: Milestone[];
}): DealEvent {
  const { dto, dealId, buyerOrganization, supplierOrganization, milestones } =
    args;
  const payload = payloadRecord(dto.payload);
  const type = eventType(dto.type, payload);
  const milestoneId = readString(payload, "milestoneId");
  const milestone = milestoneId
    ? milestones.find((candidate) => candidate.id === milestoneId)
    : undefined;
  const actorRole =
    dto.actorOrganizationId === buyerOrganization.id
      ? "buyer"
      : dto.actorOrganizationId === supplierOrganization.id
        ? "supplier"
        : dto.actorOrganizationId
          ? null
          : "system";

  const actorOrganizationName =
    actorRole === "buyer"
      ? buyerOrganization.name
      : actorRole === "supplier"
        ? supplierOrganization.name
        : null;

  return {
    id: dto.id,
    dealId,
    type,
    actorOrganizationId: dto.actorOrganizationId,
    actorOrganizationName,
    actorRole,
    payload:
      milestone || type === "review_created" || type === "commission_invoiced"
        ? {
            milestoneTitle: milestone?.title,
            rating: readNumber(payload, "rating"),
            amount: readString(payload, "amount"),
          }
        : null,
    createdAt: iso(dto.createdAt),
  };
}

function toReview(
  dto: ServerReview,
  organizations: Map<string, OrganizationSummary>,
): Review {
  const author =
    organizations.get(dto.authorOrganizationId) ??
    toOrganizationSummary({
      id: dto.authorOrganizationId,
      name: "",
      slug: "",
    });
  const subject =
    organizations.get(dto.subjectOrganizationId) ??
    toOrganizationSummary({
      id: dto.subjectOrganizationId,
      name: "",
      slug: "",
    });
  let reply: ReviewReply | null = null;

  if (dto.reply) {
    reply = {
      authorOrganization: subject,
      comment: dto.reply,
      publishedAt: iso(dto.publishedAt),
    };
  }

  const rating = Math.min(Math.max(Math.round(dto.rating), 1), 5) as
    | 1
    | 2
    | 3
    | 4
    | 5;

  return {
    id: dto.id,
    dealId: dto.dealId,
    authorOrganization: author,
    subjectOrganization: subject,
    role: dto.role === "BUYER" ? "buyer" : "supplier",
    rating,
    comment: dto.comment ?? "",
    publishedAt: iso(dto.publishedAt),
    reply,
  };
}

export function paymentFromMilestones(
  milestones: Milestone[],
  amount: number,
): DealDetail["payment"] {
  const fundedStatuses = new Set<MilestoneStatus>([
    "funded",
    "submitted",
    "accepted",
    "released",
  ]);
  const fundedAmount = milestones
    .filter((milestone) => fundedStatuses.has(milestone.status))
    .reduce((total, milestone) => total + milestone.amount, 0);
  const releasedAmount = milestones
    .filter((milestone) => milestone.status === "released")
    .reduce((total, milestone) => total + milestone.amount, 0);
  const lastUpdatedAt = milestones.reduce<string | null>(
    (latest, milestone) => {
      return !latest || milestone.updatedAt > latest
        ? milestone.updatedAt
        : latest;
    },
    null,
  );

  const status = (() => {
    if (amount <= 0) return "awaiting_funding" as const;
    if (releasedAmount >= amount) return "released" as const;
    if (fundedAmount >= amount) return "fully_funded" as const;
    if (fundedAmount > 0) return "partially_funded" as const;
    return "awaiting_funding" as const;
  })();

  return {
    status,
    fundedAmount,
    releasedAmount,
    method: "manual_escrow",
    lastUpdatedAt,
  };
}

export function toDealDetail(
  dto: ServerDealDetail,
  policy: CommissionPolicy,
): DealDetail | null {
  const viewerRole = dto.myRole ?? dto.viewerRole;

  if (!viewerRole) {
    return null;
  }

  const buyerOrganization = toOrganizationSummary(dto.buyerOrganization);
  const supplierOrganization = toOrganizationSummary(dto.supplierOrganization);
  const counterpart =
    viewerRole === "buyer" ? supplierOrganization : buyerOrganization;
  const milestones = dto.milestones.map(toMilestone);
  const organizations = new Map<string, OrganizationSummary>([
    [buyerOrganization.id, buyerOrganization],
    [supplierOrganization.id, supplierOrganization],
  ]);
  const amount = asNumber(dto.amount);

  return {
    id: dto.id,
    introductionId: dto.introductionId,
    buyerOrganization,
    supplierOrganization,
    viewerRole,
    title: dto.title,
    scope: dto.scope,
    currency: dto.currency,
    amount,
    commissionRate: asNumber(dto.commissionRate),
    commissionAmount: asNumber(dto.commissionAmount),
    status: DEAL_STATUS[dto.status],
    termsVersion: dto.termsVersion,
    buyerTermsAcceptedAt: iso(dto.buyerTermsAcceptedAt),
    supplierTermsAcceptedAt: iso(dto.supplierTermsAcceptedAt),
    termsAcceptedAt: iso(dto.termsAcceptedAt),
    createdAt: iso(dto.createdAt),
    updatedAt: iso(dto.updatedAt),
    commissionPolicy: {
      ...policy,
      rate: asNumber(dto.commissionRate),
    },
    payment: paymentFromMilestones(milestones, amount),
    milestones,
    events: dto.events.map((event) =>
      toDealEvent({
        dto: event,
        dealId: dto.id,
        buyerOrganization: dto.buyerOrganization,
        supplierOrganization: dto.supplierOrganization,
        milestones,
      }),
    ),
    reviews: dto.reviews.map((review) => toReview(review, organizations)),
    documents: [],
    counterpartOrganization: counterpart,
    contact: toContactDetails(dto.contact),
  };
}
