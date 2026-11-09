-- CreateIndex
CREATE INDEX "match_access_organizationId_accessType_grantedAt_idx" ON "match_access"("organizationId", "accessType", "grantedAt");
