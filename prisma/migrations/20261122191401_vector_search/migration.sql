-- Extensões necessárias (idempotente; em Postgres gerido podem exigir
-- ativação no painel antes de `prisma migrate deploy`).
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateEnum
CREATE TYPE "embedding_job_status" AS ENUM ('PENDING', 'RUNNING', 'DONE', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "offer_embeddings" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "offerId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "modelRevision" TEXT NOT NULL,
    "dimensions" INTEGER NOT NULL,
    "contentHash" TEXT NOT NULL,
    "embedding" vector NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "offer_embeddings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "offer_embeddings_dimensions_check" CHECK (vector_dims("embedding") = "dimensions"),
    CONSTRAINT "offer_embeddings_dimensions_range" CHECK ("dimensions" BETWEEN 128 AND 3072)
);

-- CreateTable
CREATE TABLE "need_embeddings" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "needId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "modelRevision" TEXT NOT NULL,
    "dimensions" INTEGER NOT NULL,
    "contentHash" TEXT NOT NULL,
    "embedding" vector NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "need_embeddings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "need_embeddings_dimensions_check" CHECK (vector_dims("embedding") = "dimensions"),
    CONSTRAINT "need_embeddings_dimensions_range" CHECK ("dimensions" BETWEEN 128 AND 3072)
);

-- CreateTable
CREATE TABLE "embedding_jobs" (
    "id" BIGSERIAL NOT NULL,
    "listingKind" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "status" "embedding_job_status" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextRunAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastError" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "embedding_jobs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "embedding_jobs_listingKind_check" CHECK ("listingKind" IN ('offer', 'need')),
    CONSTRAINT "embedding_jobs_attempts_check" CHECK ("attempts" >= 0)
);

-- CreateIndex
CREATE INDEX "offer_embeddings_organizationId_model_idx" ON "offer_embeddings"("organizationId", "model");

-- CreateIndex
CREATE INDEX "offer_embeddings_model_idx" ON "offer_embeddings"("model");

-- CreateIndex
CREATE UNIQUE INDEX "offer_embeddings_offerId_model_key" ON "offer_embeddings"("offerId", "model");

-- CreateIndex
CREATE INDEX "need_embeddings_organizationId_model_idx" ON "need_embeddings"("organizationId", "model");

-- CreateIndex
CREATE INDEX "need_embeddings_model_idx" ON "need_embeddings"("model");

-- CreateIndex
CREATE UNIQUE INDEX "need_embeddings_needId_model_key" ON "need_embeddings"("needId", "model");

-- CreateIndex
CREATE INDEX "embedding_jobs_status_nextRunAt_idx" ON "embedding_jobs"("status", "nextRunAt");

-- CreateIndex
CREATE INDEX "embedding_jobs_listingKind_listingId_model_idx" ON "embedding_jobs"("listingKind", "listingId", "model");

-- CreateIndex
CREATE UNIQUE INDEX "embedding_jobs_listingKind_listingId_model_contentHash_key" ON "embedding_jobs"("listingKind", "listingId", "model", "contentHash");

-- AddForeignKey
ALTER TABLE "offer_embeddings" ADD CONSTRAINT "offer_embeddings_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "offers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_embeddings" ADD CONSTRAINT "offer_embeddings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "need_embeddings" ADD CONSTRAINT "need_embeddings_needId_fkey" FOREIGN KEY ("needId") REFERENCES "needs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "need_embeddings" ADD CONSTRAINT "need_embeddings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
