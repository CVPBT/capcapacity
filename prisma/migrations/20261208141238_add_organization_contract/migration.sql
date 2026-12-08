-- AlterTable
ALTER TABLE "introductions" ADD COLUMN     "termsAcknowledgedAt" TIMESTAMPTZ(3),
ADD COLUMN     "termsAcknowledgedByUserId" TEXT;

-- CreateTable
CREATE TABLE "organization_contracts" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "termsVersion" TEXT NOT NULL,
    "acceptedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "organization_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "organization_contracts_organizationId_idx" ON "organization_contracts"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "organization_contracts_organizationId_termsVersion_key" ON "organization_contracts"("organizationId", "termsVersion");

-- AddForeignKey
ALTER TABLE "organization_contracts" ADD CONSTRAINT "organization_contracts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_contracts" ADD CONSTRAINT "organization_contracts_acceptedByUserId_fkey" FOREIGN KEY ("acceptedByUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
