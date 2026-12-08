-- CreateTable
CREATE TABLE "opportunity_feedback" (
    "id" TEXT NOT NULL,
    "introductionId" TEXT NOT NULL,
    "authorOrganizationId" TEXT NOT NULL,
    "subjectOrganizationId" TEXT NOT NULL,
    "overall" INTEGER NOT NULL,
    "communication" INTEGER,
    "quality" INTEGER,
    "timeliness" INTEGER,
    "wouldRecommend" BOOLEAN,
    "comment" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "opportunity_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "opportunity_feedback_subjectOrganizationId_createdAt_idx" ON "opportunity_feedback"("subjectOrganizationId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "opportunity_feedback_introductionId_authorOrganizationId_key" ON "opportunity_feedback"("introductionId", "authorOrganizationId");

-- AddForeignKey
ALTER TABLE "opportunity_feedback" ADD CONSTRAINT "opportunity_feedback_introductionId_fkey" FOREIGN KEY ("introductionId") REFERENCES "introductions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_feedback" ADD CONSTRAINT "opportunity_feedback_authorOrganizationId_fkey" FOREIGN KEY ("authorOrganizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_feedback" ADD CONSTRAINT "opportunity_feedback_subjectOrganizationId_fkey" FOREIGN KEY ("subjectOrganizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Ratings and comment length are also enforced by the database so a bug or a
-- manual write cannot skew the public reputation aggregate.
ALTER TABLE "opportunity_feedback"
  ADD CONSTRAINT "opportunity_feedback_ratings_check"
  CHECK (
    "overall" BETWEEN 1 AND 5
    AND ("communication" IS NULL OR "communication" BETWEEN 1 AND 5)
    AND ("quality" IS NULL OR "quality" BETWEEN 1 AND 5)
    AND ("timeliness" IS NULL OR "timeliness" BETWEEN 1 AND 5)
    AND ("comment" IS NULL OR char_length("comment") <= 1000)
  );
