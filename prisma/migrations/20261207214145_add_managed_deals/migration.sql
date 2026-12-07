-- CreateEnum
CREATE TYPE "introduction_status" AS ENUM ('REQUESTED', 'ACCEPTED', 'DECLINED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "deal_status" AS ENUM ('DRAFT', 'TERMS_ACCEPTED', 'IN_PROGRESS', 'DELIVERED', 'ACCEPTED', 'COMPLETED', 'CANCELLED', 'DISPUTED');

-- CreateEnum
CREATE TYPE "milestone_status" AS ENUM ('PENDING', 'FUNDED', 'SUBMITTED', 'ACCEPTED', 'RELEASED', 'DISPUTED');

-- CreateEnum
CREATE TYPE "deal_event_type" AS ENUM ('DEAL_CREATED', 'TERMS_ACCEPTED', 'CONTACT_REVEALED', 'MILESTONE_STATUS_CHANGED', 'PAYMENT_RECEIVED', 'PAYMENT_RELEASED', 'DEAL_STATUS_CHANGED', 'COMMISSION_INVOICED', 'REVIEW_CREATED');

-- CreateEnum
CREATE TYPE "review_role" AS ENUM ('BUYER', 'SUPPLIER');

-- CreateEnum
CREATE TYPE "commission_invoice_status" AS ENUM ('PENDING', 'INVOICED', 'PAID', 'VOID');

-- CreateTable
CREATE TABLE "introductions" (
    "id" TEXT NOT NULL,
    "offerId" TEXT,
    "needId" TEXT,
    "fromOrganizationId" TEXT NOT NULL,
    "toOrganizationId" TEXT NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "message" TEXT,
    "status" "introduction_status" NOT NULL DEFAULT 'REQUESTED',
    "fromTermsAcceptedAt" TIMESTAMPTZ(3),
    "toTermsAcceptedAt" TIMESTAMPTZ(3),
    "contactRevealedAt" TIMESTAMPTZ(3),
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "introductions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deals" (
    "id" TEXT NOT NULL,
    "introductionId" TEXT NOT NULL,
    "buyerOrganizationId" TEXT NOT NULL,
    "supplierOrganizationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "scope" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "amount" DECIMAL(14,2) NOT NULL,
    "commissionRate" DECIMAL(5,4) NOT NULL,
    "commissionAmount" DECIMAL(14,2) NOT NULL,
    "status" "deal_status" NOT NULL DEFAULT 'DRAFT',
    "acceptedAt" TIMESTAMPTZ(3),
    "completedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "deals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deal_milestones" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "dueDate" DATE,
    "acceptanceCriteria" TEXT,
    "status" "milestone_status" NOT NULL DEFAULT 'PENDING',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "deal_milestones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deal_events" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "type" "deal_event_type" NOT NULL,
    "actorUserId" TEXT,
    "actorOrganizationId" TEXT,
    "payload" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deal_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "authorOrganizationId" TEXT NOT NULL,
    "subjectOrganizationId" TEXT NOT NULL,
    "role" "review_role" NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "reply" TEXT,
    "publishedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "repliedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_invoices" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "status" "commission_invoice_status" NOT NULL DEFAULT 'PENDING',
    "issuedAt" TIMESTAMPTZ(3),
    "paidAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "commission_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "introductions_fromOrganizationId_status_createdAt_idx" ON "introductions"("fromOrganizationId", "status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "introductions_toOrganizationId_status_createdAt_idx" ON "introductions"("toOrganizationId", "status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "introductions_offerId_idx" ON "introductions"("offerId");

-- CreateIndex
CREATE INDEX "introductions_needId_idx" ON "introductions"("needId");

-- CreateIndex
CREATE INDEX "introductions_status_expiresAt_idx" ON "introductions"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "deals_introductionId_key" ON "deals"("introductionId");

-- CreateIndex
CREATE INDEX "deals_buyerOrganizationId_status_createdAt_idx" ON "deals"("buyerOrganizationId", "status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "deals_supplierOrganizationId_status_createdAt_idx" ON "deals"("supplierOrganizationId", "status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "deals_status_idx" ON "deals"("status");

-- CreateIndex
CREATE INDEX "deal_milestones_dealId_sortOrder_idx" ON "deal_milestones"("dealId", "sortOrder");

-- CreateIndex
CREATE INDEX "deal_milestones_dealId_status_idx" ON "deal_milestones"("dealId", "status");

-- CreateIndex
CREATE INDEX "deal_events_dealId_createdAt_idx" ON "deal_events"("dealId", "createdAt");

-- CreateIndex
CREATE INDEX "deal_events_type_idx" ON "deal_events"("type");

-- CreateIndex
CREATE INDEX "reviews_subjectOrganizationId_publishedAt_idx" ON "reviews"("subjectOrganizationId", "publishedAt" DESC);

-- CreateIndex
CREATE INDEX "reviews_authorOrganizationId_idx" ON "reviews"("authorOrganizationId");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_dealId_authorOrganizationId_key" ON "reviews"("dealId", "authorOrganizationId");

-- CreateIndex
CREATE UNIQUE INDEX "commission_invoices_number_key" ON "commission_invoices"("number");

-- CreateIndex
CREATE INDEX "commission_invoices_dealId_status_idx" ON "commission_invoices"("dealId", "status");

-- AddForeignKey
ALTER TABLE "introductions" ADD CONSTRAINT "introductions_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "offers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "introductions" ADD CONSTRAINT "introductions_needId_fkey" FOREIGN KEY ("needId") REFERENCES "needs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "introductions" ADD CONSTRAINT "introductions_fromOrganizationId_fkey" FOREIGN KEY ("fromOrganizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "introductions" ADD CONSTRAINT "introductions_toOrganizationId_fkey" FOREIGN KEY ("toOrganizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_introductionId_fkey" FOREIGN KEY ("introductionId") REFERENCES "introductions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_buyerOrganizationId_fkey" FOREIGN KEY ("buyerOrganizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_supplierOrganizationId_fkey" FOREIGN KEY ("supplierOrganizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_milestones" ADD CONSTRAINT "deal_milestones_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_events" ADD CONSTRAINT "deal_events_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_authorOrganizationId_fkey" FOREIGN KEY ("authorOrganizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_subjectOrganizationId_fkey" FOREIGN KEY ("subjectOrganizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_invoices" ADD CONSTRAINT "commission_invoices_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────
-- Guardrails de integridade que o Prisma não representa no schema.
--
-- Uma introdução aponta para exatamente uma listagem, as partes são
-- distintas, o contacto só é marcado como revelado depois das duas
-- aceitações e os valores monetários são positivos.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE "introductions"
  ADD CONSTRAINT "introductions_one_listing_check"
  CHECK ((("offerId" IS NOT NULL)::integer + ("needId" IS NOT NULL)::integer) = 1);

ALTER TABLE "introductions"
  ADD CONSTRAINT "introductions_distinct_parties_check"
  CHECK ("fromOrganizationId" <> "toOrganizationId");

ALTER TABLE "introductions"
  ADD CONSTRAINT "introductions_contact_after_terms_check"
  CHECK (
    "contactRevealedAt" IS NULL
    OR ("fromTermsAcceptedAt" IS NOT NULL AND "toTermsAcceptedAt" IS NOT NULL)
  );

ALTER TABLE "deals"
  ADD CONSTRAINT "deals_distinct_parties_check"
  CHECK ("buyerOrganizationId" <> "supplierOrganizationId");

ALTER TABLE "deals"
  ADD CONSTRAINT "deals_amount_positive_check"
  CHECK ("amount" > 0);

ALTER TABLE "deals"
  ADD CONSTRAINT "deals_commission_rate_check"
  CHECK ("commissionRate" >= 0 AND "commissionRate" <= 1);

ALTER TABLE "deals"
  ADD CONSTRAINT "deals_commission_amount_check"
  CHECK ("commissionAmount" >= 0);

ALTER TABLE "deal_milestones"
  ADD CONSTRAINT "deal_milestones_amount_positive_check"
  CHECK ("amount" > 0);

ALTER TABLE "reviews"
  ADD CONSTRAINT "reviews_rating_check"
  CHECK ("rating" BETWEEN 1 AND 5);

ALTER TABLE "reviews"
  ADD CONSTRAINT "reviews_distinct_parties_check"
  CHECK ("authorOrganizationId" <> "subjectOrganizationId");

ALTER TABLE "commission_invoices"
  ADD CONSTRAINT "commission_invoices_amount_check"
  CHECK ("amount" >= 0);

