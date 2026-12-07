import type {
  CommissionPolicy,
  DealDetail,
  Introduction,
  OrganizationSummary,
  UserSummary,
} from "./types";

/**
 * Deterministic fixtures for the Phase 1 UI. No tRPC, no server imports.
 *
 * The scenario set covers every introduction status, an in-progress deal, a
 * completed deal (review available), a disputed deal and all milestone states
 * except `accepted` on the disputed path. Dates sit around December 2026 so
 * relative expiry copy reads naturally.
 */

const nortech: OrganizationSummary = {
  id: "org-nortech",
  name: "Nortech Metalomecânica",
  slug: "nortech-metalomecanica",
  location: "Lisboa, PT",
};

const lusopack: OrganizationSummary = {
  id: "org-lusopack",
  name: "Lusopack Embalagens",
  slug: "lusopack-embalagens",
  location: "Leiria, PT",
};

const aveiro: OrganizationSummary = {
  id: "org-aveiro",
  name: "Aveiro Precision Components",
  slug: "aveiro-precision-components",
  location: "Aveiro, PT",
};

const douro: OrganizationSummary = {
  id: "org-douro",
  name: "Douro Cold Chain",
  slug: "douro-cold-chain",
  location: "Vila Nova de Gaia, PT",
};

const minho: OrganizationSummary = {
  id: "org-minho",
  name: "Minho Tooling",
  slug: "minho-tooling",
  location: "Braga, PT",
};

const tejo: OrganizationSummary = {
  id: "org-tejo",
  name: "Tejo Robotics",
  slug: "tejo-robotics",
  location: "Lisboa, PT",
};

export const MOCK_CURRENT_ORGANIZATION = nortech;

export const MOCK_CURRENT_USER: UserSummary = {
  id: "user-marta-nogueira",
  name: "Marta Nogueira",
};

export const MOCK_COMMISSION_POLICY: CommissionPolicy = {
  rate: 0.05,
  minimum: 250,
  maximum: 5000,
  nonCircumventionMonths: 12,
};

export const MOCK_INTRO_REQUEST_TARGET = {
  listing: {
    kind: "need" as const,
    id: "need-machined-frames",
    title: "Machined aluminium frames — 800 units",
  },
  organization: tejo,
  contact: {
    name: "Hugo Pires",
    email: "hugo.pires@tejo-robotics.pt",
    phone: "+351 21 555 030",
  },
};

export const MOCK_INTRODUCTIONS: Introduction[] = [
  {
    id: "intro-lusopack-housings",
    offerId: "offer-cnc-housings",
    needId: null,
    listing: {
      kind: "offer",
      id: "offer-cnc-housings",
      title: "CNC machining — anodised aluminium housings",
    },
    fromOrganization: lusopack,
    toOrganization: nortech,
    requestedBy: { id: "user-ines-carvalho", name: "Inês Carvalho" },
    message:
      "We need 12,000 anodised aluminium housings for a February launch. Can Nortech handle the volume and the surface finish?",
    status: "requested",
    fromTermsAcceptedAt: "2026-12-04T10:20:00.000Z",
    toTermsAcceptedAt: null,
    contactRevealedAt: null,
    contact: {
      name: "Inês Carvalho",
      email: "ines.carvalho@lusopack.pt",
      phone: "+351 244 555 120",
    },
    expiresAt: "2026-12-18T23:59:00.000Z",
    createdAt: "2026-12-04T10:20:00.000Z",
    updatedAt: "2026-12-04T10:20:00.000Z",
    direction: "inbox",
    dealId: null,
  },
  {
    id: "intro-aveiro-milling",
    offerId: "offer-5axis-milling",
    needId: null,
    listing: {
      kind: "offer",
      id: "offer-5axis-milling",
      title: "5-axis CNC milling — batch production",
    },
    fromOrganization: aveiro,
    toOrganization: nortech,
    requestedBy: { id: "user-rui-almeida", name: "Rui Almeida" },
    message:
      "We have a recurring programme that exceeds our milling capacity from January. Interested in a 12-month framework?",
    status: "accepted",
    fromTermsAcceptedAt: "2026-11-17T09:10:00.000Z",
    toTermsAcceptedAt: "2026-11-18T14:05:00.000Z",
    contactRevealedAt: "2026-11-18T14:05:00.000Z",
    contact: {
      name: "Rui Almeida",
      email: "rui.almeida@aveiroprecision.pt",
      phone: "+351 234 555 018",
    },
    expiresAt: "2027-01-15T23:59:00.000Z",
    createdAt: "2026-11-16T09:12:00.000Z",
    updatedAt: "2026-11-18T14:05:00.000Z",
    direction: "inbox",
    dealId: "deal-nortech-aveiro",
  },
  {
    id: "intro-douro-racks",
    offerId: "offer-rack-frames",
    needId: null,
    listing: {
      kind: "offer",
      id: "offer-rack-frames",
      title: "Stainless steel fabrication — 400 rack frames",
    },
    fromOrganization: douro,
    toOrganization: nortech,
    requestedBy: { id: "user-sofia-meireles", name: "Sofia Meireles" },
    message:
      "We need 400 stainless rack frames for a cold-storage retrofit. Delivery is split in three batches, with installation of the first one.",
    status: "accepted",
    fromTermsAcceptedAt: "2026-10-08T11:00:00.000Z",
    toTermsAcceptedAt: "2026-10-09T08:40:00.000Z",
    contactRevealedAt: "2026-10-09T08:40:00.000Z",
    contact: {
      name: "Sofia Meireles",
      email: "sofia.meireles@dourocoldchain.pt",
      phone: "+351 220 555 044",
    },
    expiresAt: "2027-01-07T23:59:00.000Z",
    createdAt: "2026-10-07T15:30:00.000Z",
    updatedAt: "2026-10-09T08:40:00.000Z",
    direction: "inbox",
    dealId: "deal-douro-disputed",
  },
  {
    id: "intro-minho-inserts-expired",
    offerId: "offer-wire-edm",
    needId: null,
    listing: {
      kind: "offer",
      id: "offer-wire-edm",
      title: "Wire EDM and surface grinding — batch work",
    },
    fromOrganization: minho,
    toOrganization: nortech,
    requestedBy: { id: "user-joao-barbosa", name: "João Barbosa" },
    message:
      "We are looking for a local partner for wire EDM and grinding of 1,200 tool steel inserts.",
    status: "expired",
    fromTermsAcceptedAt: "2026-10-20T09:05:00.000Z",
    toTermsAcceptedAt: null,
    contactRevealedAt: null,
    contact: {
      name: "João Barbosa",
      email: "joao.barbosa@minhotooling.pt",
      phone: "+351 253 555 077",
    },
    expiresAt: "2026-11-03T23:59:00.000Z",
    createdAt: "2026-10-20T09:05:00.000Z",
    updatedAt: "2026-11-04T00:05:00.000Z",
    direction: "inbox",
    dealId: null,
  },
  {
    id: "intro-minho-turning-sent",
    offerId: "offer-precision-turning",
    needId: null,
    listing: {
      kind: "offer",
      id: "offer-precision-turning",
      title: "Precision turning — 20,000 parts",
    },
    fromOrganization: nortech,
    toOrganization: minho,
    requestedBy: MOCK_CURRENT_USER,
    message:
      "We have a 20,000-part stainless turning programme starting in February. Can Minho quote for the full batch?",
    status: "requested",
    fromTermsAcceptedAt: "2026-12-06T16:45:00.000Z",
    toTermsAcceptedAt: null,
    contactRevealedAt: null,
    contact: {
      name: "João Barbosa",
      email: "joao.barbosa@minhotooling.pt",
      phone: "+351 253 555 077",
    },
    expiresAt: "2026-12-20T23:59:00.000Z",
    createdAt: "2026-12-06T16:45:00.000Z",
    updatedAt: "2026-12-06T16:45:00.000Z",
    direction: "outbox",
    dealId: null,
  },
  {
    id: "intro-aveiro-tooling-declined",
    offerId: "offer-aveiro-mould-refurbishment",
    needId: null,
    listing: {
      kind: "offer",
      id: "offer-aveiro-mould-refurbishment",
      title: "Injection mould refurbishment — up to 8 cavities",
    },
    fromOrganization: nortech,
    toOrganization: aveiro,
    requestedBy: MOCK_CURRENT_USER,
    message:
      "We may need a second supplier for mould refurbishment in Q1. Could we introduce the teams?",
    status: "declined",
    fromTermsAcceptedAt: "2026-10-28T13:10:00.000Z",
    toTermsAcceptedAt: null,
    contactRevealedAt: null,
    contact: {
      name: "Rui Almeida",
      email: "rui.almeida@aveiroprecision.pt",
      phone: "+351 234 555 018",
    },
    expiresAt: "2026-11-11T23:59:00.000Z",
    createdAt: "2026-10-28T13:10:00.000Z",
    updatedAt: "2026-10-30T09:25:00.000Z",
    direction: "outbox",
    dealId: null,
  },
  {
    id: "intro-minho-mould-completed",
    offerId: "offer-minho-mould-refurbishment",
    needId: null,
    listing: {
      kind: "offer",
      id: "offer-minho-mould-refurbishment",
      title: "Injection mould refurbishment — 4 cavities",
    },
    fromOrganization: nortech,
    toOrganization: minho,
    requestedBy: MOCK_CURRENT_USER,
    message:
      "Our 4-cavity mould needs new inserts and cooling circuits before the next production run. Can you take it in September?",
    status: "accepted",
    fromTermsAcceptedAt: "2026-09-08T10:15:00.000Z",
    toTermsAcceptedAt: "2026-09-12T09:00:00.000Z",
    contactRevealedAt: "2026-09-12T09:00:00.000Z",
    contact: {
      name: "João Barbosa",
      email: "joao.barbosa@minhotooling.pt",
      phone: "+351 253 555 077",
    },
    expiresAt: "2026-09-25T23:59:00.000Z",
    createdAt: "2026-09-04T14:20:00.000Z",
    updatedAt: "2026-09-12T09:00:00.000Z",
    direction: "outbox",
    dealId: "deal-minho-completed",
  },
];

const inProgressDeal: DealDetail = {
  id: "deal-nortech-aveiro",
  introductionId: "intro-aveiro-milling",
  buyerOrganization: aveiro,
  supplierOrganization: nortech,
  viewerRole: "supplier",
  title: "Aluminium housings — 12,000 units",
  scope:
    "Machining, anodising and packing of 12,000 aluminium housings for Aveiro Precision's February programme. Delivery in two batches, with first-article approval before serial production.",
  currency: "EUR",
  amount: 48000,
  commissionRate: 0.05,
  commissionAmount: 2400,
  status: "in_progress",
  createdAt: "2026-11-18T14:10:00.000Z",
  updatedAt: "2026-12-05T17:20:00.000Z",
  commissionPolicy: MOCK_COMMISSION_POLICY,
  payment: {
    status: "partially_funded",
    fundedAmount: 28000,
    releasedAmount: 8000,
    method: "manual_escrow",
    lastUpdatedAt: "2026-12-02T09:15:00.000Z",
  },
  milestones: [
    {
      id: "milestone-aveiro-setup",
      dealId: "deal-nortech-aveiro",
      title: "Setup and first article",
      amount: 8000,
      dueDate: "2026-11-28T17:00:00.000Z",
      acceptanceCriteria:
        "First article approved by the buyer; dimensional report signed off.",
      status: "released",
      sortOrder: 1,
    },
    {
      id: "milestone-aveiro-batch-1",
      dealId: "deal-nortech-aveiro",
      title: "Production batch 1 — 6,000 units",
      amount: 20000,
      dueDate: "2026-12-18T17:00:00.000Z",
      acceptanceCriteria:
        "6,000 units delivered to Aveiro; visual and dimensional checks passed.",
      status: "submitted",
      sortOrder: 2,
    },
    {
      id: "milestone-aveiro-batch-2",
      dealId: "deal-nortech-aveiro",
      title: "Production batch 2 — 6,000 units",
      amount: 20000,
      dueDate: "2027-01-22T17:00:00.000Z",
      acceptanceCriteria:
        "Remaining units delivered and accepted; final packing list confirmed.",
      status: "pending",
      sortOrder: 3,
    },
  ],
  events: [
    {
      id: "event-aveiro-intro-requested",
      dealId: "deal-nortech-aveiro",
      type: "introduction_requested",
      actorOrganizationId: aveiro.id,
      actorOrganizationName: aveiro.name,
      actorRole: "buyer",
      payload: null,
      createdAt: "2026-11-16T09:12:00.000Z",
    },
    {
      id: "event-aveiro-intro-accepted",
      dealId: "deal-nortech-aveiro",
      type: "introduction_accepted",
      actorOrganizationId: nortech.id,
      actorOrganizationName: nortech.name,
      actorRole: "supplier",
      payload: null,
      createdAt: "2026-11-18T14:05:00.000Z",
    },
    {
      id: "event-aveiro-deal-created",
      dealId: "deal-nortech-aveiro",
      type: "deal_created",
      actorOrganizationId: aveiro.id,
      actorOrganizationName: aveiro.name,
      actorRole: "buyer",
      payload: null,
      createdAt: "2026-11-18T14:10:00.000Z",
    },
    {
      id: "event-aveiro-funding-1",
      dealId: "deal-nortech-aveiro",
      type: "milestone_funded",
      actorOrganizationId: aveiro.id,
      actorOrganizationName: aveiro.name,
      actorRole: "buyer",
      payload: { milestoneTitle: "Setup and first article" },
      createdAt: "2026-11-25T11:30:00.000Z",
    },
    {
      id: "event-aveiro-release-1",
      dealId: "deal-nortech-aveiro",
      type: "milestone_released",
      actorOrganizationId: null,
      actorOrganizationName: null,
      actorRole: "system",
      payload: { milestoneTitle: "Setup and first article" },
      createdAt: "2026-11-28T16:40:00.000Z",
    },
    {
      id: "event-aveiro-funding-2",
      dealId: "deal-nortech-aveiro",
      type: "milestone_funded",
      actorOrganizationId: aveiro.id,
      actorOrganizationName: aveiro.name,
      actorRole: "buyer",
      payload: { milestoneTitle: "Production batch 1 — 6,000 units" },
      createdAt: "2026-12-02T09:15:00.000Z",
    },
    {
      id: "event-aveiro-submitted-2",
      dealId: "deal-nortech-aveiro",
      type: "milestone_submitted",
      actorOrganizationId: nortech.id,
      actorOrganizationName: nortech.name,
      actorRole: "supplier",
      payload: { milestoneTitle: "Production batch 1 — 6,000 units" },
      createdAt: "2026-12-05T17:20:00.000Z",
    },
  ],
  reviews: [],
  documents: [
    {
      id: "doc-aveiro-proposal",
      name: "Proposal — Nortech v2.pdf",
      kind: "proposal",
      addedAt: "2026-11-18T14:10:00.000Z",
    },
    {
      id: "doc-aveiro-po",
      name: "PO-2026-044.pdf",
      kind: "purchase_order",
      addedAt: "2026-11-22T10:05:00.000Z",
    },
    {
      id: "doc-aveiro-invoice",
      name: "FT 2026/118.pdf",
      kind: "invoice",
      addedAt: "2026-11-27T15:30:00.000Z",
    },
  ],
};

const completedDeal: DealDetail = {
  id: "deal-minho-completed",
  introductionId: "intro-minho-mould-completed",
  buyerOrganization: nortech,
  supplierOrganization: minho,
  viewerRole: "buyer",
  title: "Injection mould refurbishment",
  scope:
    "Full refurbishment of a 4-cavity injection mould, including new inserts, cooling circuits and trial runs at Minho Tooling.",
  currency: "EUR",
  amount: 22500,
  commissionRate: 0.05,
  commissionAmount: 1125,
  status: "completed",
  createdAt: "2026-09-12T09:05:00.000Z",
  updatedAt: "2026-11-24T16:00:00.000Z",
  commissionPolicy: MOCK_COMMISSION_POLICY,
  payment: {
    status: "released",
    fundedAmount: 22500,
    releasedAmount: 22500,
    method: "manual_escrow",
    lastUpdatedAt: "2026-11-24T16:00:00.000Z",
  },
  milestones: [
    {
      id: "milestone-minho-diagnosis",
      dealId: "deal-minho-completed",
      title: "Diagnosis and strip-down",
      amount: 4500,
      dueDate: "2026-09-26T17:00:00.000Z",
      acceptanceCriteria:
        "Inspection report with worn parts identified and a repair plan approved.",
      status: "released",
      sortOrder: 1,
    },
    {
      id: "milestone-minho-machining",
      dealId: "deal-minho-completed",
      title: "Machining and assembly",
      amount: 12000,
      dueDate: "2026-10-31T17:00:00.000Z",
      acceptanceCriteria:
        "New inserts fitted, cooling circuits tested and mould assembled to drawing.",
      status: "released",
      sortOrder: 2,
    },
    {
      id: "milestone-minho-trials",
      dealId: "deal-minho-completed",
      title: "Trials and handover",
      amount: 6000,
      dueDate: "2026-11-20T17:00:00.000Z",
      acceptanceCriteria:
        "Trial run of 200 parts approved; tool handed over with maintenance sheet.",
      status: "released",
      sortOrder: 3,
    },
  ],
  events: [
    {
      id: "event-minho-intro-requested",
      dealId: "deal-minho-completed",
      type: "introduction_requested",
      actorOrganizationId: nortech.id,
      actorOrganizationName: nortech.name,
      actorRole: "buyer",
      payload: null,
      createdAt: "2026-09-04T14:20:00.000Z",
    },
    {
      id: "event-minho-terms",
      dealId: "deal-minho-completed",
      type: "terms_accepted",
      actorOrganizationId: minho.id,
      actorOrganizationName: minho.name,
      actorRole: "supplier",
      payload: null,
      createdAt: "2026-09-12T09:00:00.000Z",
    },
    {
      id: "event-minho-deal-created",
      dealId: "deal-minho-completed",
      type: "deal_created",
      actorOrganizationId: nortech.id,
      actorOrganizationName: nortech.name,
      actorRole: "buyer",
      payload: null,
      createdAt: "2026-09-12T09:05:00.000Z",
    },
    {
      id: "event-minho-release-1",
      dealId: "deal-minho-completed",
      type: "milestone_released",
      actorOrganizationId: null,
      actorOrganizationName: null,
      actorRole: "system",
      payload: { milestoneTitle: "Diagnosis and strip-down" },
      createdAt: "2026-09-29T10:20:00.000Z",
    },
    {
      id: "event-minho-release-2",
      dealId: "deal-minho-completed",
      type: "milestone_released",
      actorOrganizationId: null,
      actorOrganizationName: null,
      actorRole: "system",
      payload: { milestoneTitle: "Machining and assembly" },
      createdAt: "2026-11-02T15:10:00.000Z",
    },
    {
      id: "event-minho-release-3",
      dealId: "deal-minho-completed",
      type: "milestone_released",
      actorOrganizationId: null,
      actorOrganizationName: null,
      actorRole: "system",
      payload: { milestoneTitle: "Trials and handover" },
      createdAt: "2026-11-21T11:00:00.000Z",
    },
    {
      id: "event-minho-completed",
      dealId: "deal-minho-completed",
      type: "deal_completed",
      actorOrganizationId: null,
      actorOrganizationName: null,
      actorRole: "system",
      payload: null,
      createdAt: "2026-11-24T16:00:00.000Z",
    },
  ],
  reviews: [],
  documents: [
    {
      id: "doc-minho-proposal",
      name: "Proposal — Minho Tooling.pdf",
      kind: "proposal",
      addedAt: "2026-09-12T09:05:00.000Z",
    },
    {
      id: "doc-minho-po",
      name: "PO-2026-031.pdf",
      kind: "purchase_order",
      addedAt: "2026-09-14T11:40:00.000Z",
    },
    {
      id: "doc-minho-invoice",
      name: "FT 2026/092.pdf",
      kind: "invoice",
      addedAt: "2026-11-21T11:20:00.000Z",
    },
    {
      id: "doc-minho-checklist",
      name: "Handover checklist.pdf",
      kind: "other",
      addedAt: "2026-11-21T11:30:00.000Z",
    },
  ],
};

const disputedDeal: DealDetail = {
  id: "deal-douro-disputed",
  introductionId: "intro-douro-racks",
  buyerOrganization: douro,
  supplierOrganization: nortech,
  viewerRole: "supplier",
  title: "Stainless steel rack frames — 400 units",
  scope:
    "Fabrication of 400 stainless steel rack frames in three batches, including on-site installation of the first batch.",
  currency: "EUR",
  amount: 16800,
  commissionRate: 0.05,
  commissionAmount: 840,
  status: "disputed",
  createdAt: "2026-10-09T08:50:00.000Z",
  updatedAt: "2026-12-03T10:15:00.000Z",
  commissionPolicy: MOCK_COMMISSION_POLICY,
  payment: {
    status: "partially_funded",
    fundedAmount: 12600,
    releasedAmount: 4200,
    method: "manual_escrow",
    lastUpdatedAt: "2026-11-03T10:00:00.000Z",
  },
  milestones: [
    {
      id: "milestone-douro-prototype",
      dealId: "deal-douro-disputed",
      title: "Prototype batch — 20 frames",
      amount: 4200,
      dueDate: "2026-10-30T17:00:00.000Z",
      acceptanceCriteria:
        "Prototype batch installed and approved for serial production.",
      status: "released",
      sortOrder: 1,
    },
    {
      id: "milestone-douro-production",
      dealId: "deal-douro-disputed",
      title: "Production — 400 frames",
      amount: 8400,
      dueDate: "2026-11-28T17:00:00.000Z",
      acceptanceCriteria:
        "Dimensional tolerance of ±1.5 mm and 304 stainless finish per drawing.",
      status: "disputed",
      sortOrder: 2,
    },
    {
      id: "milestone-douro-installation",
      dealId: "deal-douro-disputed",
      title: "Delivery and installation",
      amount: 4200,
      dueDate: "2026-12-19T17:00:00.000Z",
      acceptanceCriteria:
        "All frames delivered and installed on site; punch list closed.",
      status: "pending",
      sortOrder: 3,
    },
  ],
  events: [
    {
      id: "event-douro-intro-requested",
      dealId: "deal-douro-disputed",
      type: "introduction_requested",
      actorOrganizationId: douro.id,
      actorOrganizationName: douro.name,
      actorRole: "buyer",
      payload: null,
      createdAt: "2026-10-07T15:30:00.000Z",
    },
    {
      id: "event-douro-deal-created",
      dealId: "deal-douro-disputed",
      type: "deal_created",
      actorOrganizationId: douro.id,
      actorOrganizationName: douro.name,
      actorRole: "buyer",
      payload: null,
      createdAt: "2026-10-09T08:50:00.000Z",
    },
    {
      id: "event-douro-funding-1",
      dealId: "deal-douro-disputed",
      type: "milestone_funded",
      actorOrganizationId: douro.id,
      actorOrganizationName: douro.name,
      actorRole: "buyer",
      payload: { milestoneTitle: "Prototype batch — 20 frames" },
      createdAt: "2026-10-15T09:35:00.000Z",
    },
    {
      id: "event-douro-release-1",
      dealId: "deal-douro-disputed",
      type: "milestone_released",
      actorOrganizationId: null,
      actorOrganizationName: null,
      actorRole: "system",
      payload: { milestoneTitle: "Prototype batch — 20 frames" },
      createdAt: "2026-10-30T16:15:00.000Z",
    },
    {
      id: "event-douro-funding-2",
      dealId: "deal-douro-disputed",
      type: "milestone_funded",
      actorOrganizationId: douro.id,
      actorOrganizationName: douro.name,
      actorRole: "buyer",
      payload: { milestoneTitle: "Production — 400 frames" },
      createdAt: "2026-11-03T10:00:00.000Z",
    },
    {
      id: "event-douro-submitted-2",
      dealId: "deal-douro-disputed",
      type: "milestone_submitted",
      actorOrganizationId: nortech.id,
      actorOrganizationName: nortech.name,
      actorRole: "supplier",
      payload: { milestoneTitle: "Production — 400 frames" },
      createdAt: "2026-11-26T17:45:00.000Z",
    },
    {
      id: "event-douro-dispute",
      dealId: "deal-douro-disputed",
      type: "dispute_opened",
      actorOrganizationId: douro.id,
      actorOrganizationName: douro.name,
      actorRole: "buyer",
      payload: {
        note: "Dimensional deviations were found on the second batch. We are waiting for a corrective plan.",
      },
      createdAt: "2026-12-03T10:15:00.000Z",
    },
  ],
  reviews: [],
  documents: [
    {
      id: "doc-douro-proposal",
      name: "Proposal — Nortech v1.pdf",
      kind: "proposal",
      addedAt: "2026-10-09T08:50:00.000Z",
    },
    {
      id: "doc-douro-po",
      name: "PO-2026-052.pdf",
      kind: "purchase_order",
      addedAt: "2026-10-10T12:30:00.000Z",
    },
    {
      id: "doc-douro-invoice",
      name: "FT 2026/104.pdf",
      kind: "invoice",
      addedAt: "2026-10-30T16:30:00.000Z",
    },
  ],
};

export const MOCK_DEALS: Record<string, DealDetail> = {
  [inProgressDeal.id]: inProgressDeal,
  [completedDeal.id]: completedDeal,
  [disputedDeal.id]: disputedDeal,
};

export function getMockDeal(id: string): DealDetail | null {
  return MOCK_DEALS[id] ?? null;
}
