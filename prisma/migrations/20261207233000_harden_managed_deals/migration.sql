-- AlterEnum
ALTER TYPE "deal_event_type" ADD VALUE 'TERMS_ACCEPTED_BY_PARTY';

-- AlterTable
ALTER TABLE "deals" ADD COLUMN     "buyerTermsAcceptedAt" TIMESTAMPTZ(3),
ADD COLUMN     "supplierTermsAcceptedAt" TIMESTAMPTZ(3),
ADD COLUMN     "termsAcceptedAt" TIMESTAMPTZ(3),
ADD COLUMN     "termsVersion" TEXT;

-- AlterTable
ALTER TABLE "introductions" ADD COLUMN     "activeKey" TEXT,
ADD COLUMN     "fromTermsVersion" TEXT,
ADD COLUMN     "requesterListingId" TEXT,
ADD COLUMN     "toTermsVersion" TEXT;

-- AlterTable
ALTER TABLE "reviews" ALTER COLUMN "publishedAt" DROP DEFAULT;

-- Backfill `activeKey` for at most one active introduction per organization
-- pair and target listing. Legacy rows only know the target listing (the
-- requester listing was not persisted), so the key uses that single listing.
WITH ranked AS (
  SELECT
    "id",
    row_number() OVER (
      PARTITION BY
        LEAST("fromOrganizationId", "toOrganizationId"),
        GREATEST("fromOrganizationId", "toOrganizationId"),
        COALESCE("offerId", "needId")
      ORDER BY "createdAt" ASC, "id" ASC
    ) AS position
  FROM "introductions"
  WHERE "status" IN ('REQUESTED', 'ACCEPTED')
)
UPDATE "introductions" AS introduction
SET "activeKey" =
  LEAST(introduction."fromOrganizationId", introduction."toOrganizationId")
  || '|'
  || GREATEST(introduction."fromOrganizationId", introduction."toOrganizationId")
  || '|'
  || COALESCE(introduction."offerId", introduction."needId")
FROM ranked
WHERE introduction."id" = ranked."id" AND ranked."position" = 1;

-- CreateIndex
CREATE UNIQUE INDEX "introductions_activeKey_key" ON "introductions"("activeKey");

-- DropForeignKey
ALTER TABLE "commission_invoices" DROP CONSTRAINT "commission_invoices_dealId_fkey";

-- DropForeignKey
ALTER TABLE "deal_events" DROP CONSTRAINT "deal_events_dealId_fkey";

-- DropForeignKey
ALTER TABLE "deals" DROP CONSTRAINT "deals_buyerOrganizationId_fkey";

-- DropForeignKey
ALTER TABLE "deals" DROP CONSTRAINT "deals_supplierOrganizationId_fkey";

-- DropForeignKey
ALTER TABLE "reviews" DROP CONSTRAINT "reviews_authorOrganizationId_fkey";

-- DropForeignKey
ALTER TABLE "reviews" DROP CONSTRAINT "reviews_dealId_fkey";

-- DropForeignKey
ALTER TABLE "reviews" DROP CONSTRAINT "reviews_subjectOrganizationId_fkey";

-- Retention: histórico financeiro e de auditoria não pode ser apagado em
-- cascata com a organização, listagem ou negócio. Só o staff pode removê-lo
-- manualmente depois de um processo explícito.
ALTER TABLE "deals" ADD CONSTRAINT "deals_buyerOrganizationId_fkey" FOREIGN KEY ("buyerOrganizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "deals" ADD CONSTRAINT "deals_supplierOrganizationId_fkey" FOREIGN KEY ("supplierOrganizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "deal_events" ADD CONSTRAINT "deal_events_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "reviews" ADD CONSTRAINT "reviews_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "reviews" ADD CONSTRAINT "reviews_authorOrganizationId_fkey" FOREIGN KEY ("authorOrganizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "reviews" ADD CONSTRAINT "reviews_subjectOrganizationId_fkey" FOREIGN KEY ("subjectOrganizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "commission_invoices" ADD CONSTRAINT "commission_invoices_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
