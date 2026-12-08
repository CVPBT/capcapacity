-- CreateEnum
CREATE TYPE "deal_report_status" AS ENUM ('REPORTED', 'CONFIRMED', 'DISPUTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "deal_report_invoice_status" AS ENUM ('PENDING', 'INVOICED', 'PAID', 'WAIVED');

-- CreateTable
CREATE TABLE "deal_reports" (
    "id" TEXT NOT NULL,
    "introductionId" TEXT NOT NULL,
    "reporterOrganizationId" TEXT NOT NULL,
    "reporterUserId" TEXT NOT NULL,
    "counterpartOrganizationId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "closedAt" TIMESTAMPTZ(3) NOT NULL,
    "status" "deal_report_status" NOT NULL DEFAULT 'REPORTED',
    "commissionRate" DECIMAL(5,4) NOT NULL,
    "commissionAmount" DECIMAL(14,2) NOT NULL,
    "invoiceStatus" "deal_report_invoice_status" NOT NULL DEFAULT 'PENDING',
    "invoiceNumber" TEXT,
    "invoicedAt" TIMESTAMPTZ(3),
    "paidAt" TIMESTAMPTZ(3),
    "notes" TEXT,
    "confirmedAt" TIMESTAMPTZ(3),
    "confirmedByUserId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "deal_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "deal_reports_introductionId_key" ON "deal_reports"("introductionId");

-- CreateIndex
CREATE INDEX "deal_reports_reporterOrganizationId_createdAt_idx" ON "deal_reports"("reporterOrganizationId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "deal_reports_counterpartOrganizationId_createdAt_idx" ON "deal_reports"("counterpartOrganizationId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "deal_reports_status_createdAt_idx" ON "deal_reports"("status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "deal_reports_invoiceStatus_createdAt_idx" ON "deal_reports"("invoiceStatus", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "deal_reports" ADD CONSTRAINT "deal_reports_introductionId_fkey" FOREIGN KEY ("introductionId") REFERENCES "introductions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_reports" ADD CONSTRAINT "deal_reports_reporterOrganizationId_fkey" FOREIGN KEY ("reporterOrganizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_reports" ADD CONSTRAINT "deal_reports_reporterUserId_fkey" FOREIGN KEY ("reporterUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_reports" ADD CONSTRAINT "deal_reports_counterpartOrganizationId_fkey" FOREIGN KEY ("counterpartOrganizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_reports" ADD CONSTRAINT "deal_reports_confirmedByUserId_fkey" FOREIGN KEY ("confirmedByUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

