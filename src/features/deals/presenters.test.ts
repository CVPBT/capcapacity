import { describe, expect, it } from "vitest";
import {
  type ServerDealDetail,
  type ServerIntroduction,
  toDealDetail,
  toIntroduction,
} from "./presenters";

const createdAt = new Date("2026-12-01T10:00:00.000Z");

const POLICY = {
  rate: 0.05,
  minimum: 250,
  maximum: 5000,
  nonCircumventionMonths: 12,
} as const;

function introduction(
  overrides: Partial<ServerIntroduction> = {},
): ServerIntroduction {
  return {
    id: "intro-1",
    direction: "inbox",
    status: "REQUESTED",
    message: "Segredo antes da aceitação",
    messageHidden: true,
    offer: { id: "offer-1", title: "CNC machining", status: "ACTIVE" },
    need: null,
    requesterListing: {
      id: "need-1",
      title: "Preciso de maquinação CNC",
      kind: "need",
      status: "ACTIVE",
    },
    matchPath: "/matches/offer-1/need-1",
    dealId: null,
    report: null,
    requestedByUserId: "user-1",
    fromOrganization: { id: "org-a", name: "A", slug: "a" },
    toOrganization: { id: "org-b", name: "B", slug: "b" },
    counterpart: { id: "org-a", name: "A", slug: "a" },
    fromTermsAcceptedAt: createdAt,
    toTermsAcceptedAt: null,
    fromTermsVersion: "2026-12-07",
    toTermsVersion: null,
    contactRevealedAt: null,
    expiresAt: new Date("2027-01-01T10:00:00.000Z"),
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  };
}

function deal(overrides: Partial<ServerDealDetail> = {}): ServerDealDetail {
  return {
    id: "deal-1",
    introductionId: "intro-1",
    title: "Aluminium housings",
    status: "TERMS_ACCEPTED",
    currency: "EUR",
    amount: "1000.00",
    commissionRate: "0.0500",
    commissionAmount: "250.00",
    buyerOrganizationId: "org-buyer",
    supplierOrganizationId: "org-supplier",
    buyerOrganization: {
      id: "org-buyer",
      name: "Buyer",
      slug: "buyer",
    },
    supplierOrganization: {
      id: "org-supplier",
      name: "Supplier",
      slug: "supplier",
    },
    myRole: "buyer",
    viewerRole: "buyer",
    termsVersion: "2026-12-07",
    buyerTermsAcceptedAt: createdAt,
    supplierTermsAcceptedAt: createdAt,
    termsAcceptedAt: createdAt,
    acceptedAt: null,
    completedAt: null,
    createdAt,
    updatedAt: createdAt,
    scope: "Machining",
    milestones: [
      {
        id: "milestone-1",
        dealId: "deal-1",
        title: "Setup",
        amount: "400.00",
        dueDate: null,
        acceptanceCriteria: null,
        status: "RELEASED",
        sortOrder: 0,
        createdAt,
        updatedAt: createdAt,
      },
      {
        id: "milestone-2",
        dealId: "deal-1",
        title: "Production",
        amount: "600.00",
        dueDate: null,
        acceptanceCriteria: null,
        status: "SUBMITTED",
        sortOrder: 1,
        createdAt,
        updatedAt: createdAt,
      },
    ],
    events: [
      {
        id: "event-1",
        type: "MILESTONE_STATUS_CHANGED",
        actorUserId: null,
        actorOrganizationId: "org-supplier",
        payload: {
          milestoneId: "milestone-2",
          action: "submit",
          from: "FUNDED",
          to: "SUBMITTED",
        },
        createdAt,
      },
      {
        id: "event-2",
        type: "DEAL_STATUS_CHANGED",
        actorUserId: null,
        actorOrganizationId: null,
        payload: { from: "IN_PROGRESS", to: "COMPLETED" },
        createdAt,
      },
    ],
    reviews: [],
    commissionInvoices: [],
    counterpartOrganization: {
      id: "org-supplier",
      name: "Supplier",
      slug: "supplier",
    },
    contact: null,
    ...overrides,
  };
}

describe("presenters", () => {
  it("maps the introduction DTO without leaking a hidden message or contact", () => {
    const mapped = toIntroduction(introduction());

    expect(mapped.status).toBe("requested");
    expect(mapped.listing).toEqual({
      kind: "offer",
      id: "offer-1",
      title: "CNC machining",
      active: true,
    });
    expect(mapped.requesterListing).toEqual({
      kind: "need",
      id: "need-1",
      title: "Preciso de maquinação CNC",
      active: true,
    });
    expect(mapped.matchPath).toBe("/matches/offer-1/need-1");
    expect(mapped.message).toBeNull();
    expect(mapped.messageHidden).toBe(true);
    expect(mapped.contact).toBeNull();
    expect(mapped.createdAt).toBe(createdAt.toISOString());
  });

  it("only carries contact when intro.get included it after the reveal", () => {
    const mapped = toIntroduction(
      introduction({
        status: "ACCEPTED",
        message: "Contacto revelado",
        messageHidden: false,
        toTermsAcceptedAt: createdAt,
        contactRevealedAt: createdAt,
        contact: {
          name: "Rita",
          email: "rita@example.com",
          phone: "+351 900 000 000",
        },
      }),
    );

    expect(mapped.status).toBe("accepted");
    expect(mapped.message).toBe("Contacto revelado");
    expect(mapped.contact).toEqual({
      name: "Rita",
      email: "rita@example.com",
      phone: "+351 900 000 000",
    });
  });

  it("maps the reported deal state attached to an introduction", () => {
    const mapped = toIntroduction(
      introduction({
        report: {
          id: "report-1",
          status: "CONFIRMED",
          amount: "12500.00",
          currency: "EUR",
          commissionAmount: "625.00",
          confirmedAt: createdAt,
          invoiceStatus: "PENDING",
          reporterOrganizationId: "org-a",
          createdAt,
        },
      }),
    );

    expect(mapped.report).toEqual({
      id: "report-1",
      status: "confirmed",
      amount: 12500,
      currency: "EUR",
      commissionAmount: 625,
      confirmedAt: createdAt.toISOString(),
      invoiceStatus: "pending",
      reporterOrganizationId: "org-a",
      createdAt: createdAt.toISOString(),
    });
  });

  it("maps the deal DTO, money and payment progress", () => {
    const mapped = toDealDetail(deal(), POLICY);

    expect(mapped).not.toBeNull();
    expect(mapped?.status).toBe("terms_accepted");
    expect(mapped?.amount).toBe(1000);
    expect(mapped?.commissionRate).toBe(0.05);
    expect(mapped?.commissionAmount).toBe(250);
    expect(mapped?.milestones.map((milestone) => milestone.amount)).toEqual([
      400, 600,
    ]);
    expect(mapped?.payment.fundedAmount).toBe(1000);
    expect(mapped?.payment.releasedAmount).toBe(400);
    expect(mapped?.payment.status).toBe("fully_funded");
    expect(mapped?.contact).toBeNull();
    expect(mapped?.documents).toEqual([]);
  });

  it("maps server events to the timeline types and titles", () => {
    const mapped = toDealDetail(deal(), POLICY);

    expect(mapped?.events[0]).toMatchObject({
      type: "milestone_status_changed",
      actorRole: "supplier",
      actorOrganizationName: "Supplier",
      payload: { milestoneTitle: "Production" },
    });
    expect(mapped?.events[1]).toMatchObject({
      type: "deal_completed",
      actorRole: "system",
    });
  });
});
