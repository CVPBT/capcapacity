-- CreateEnum
CREATE TYPE "ModerationEntityKind" AS ENUM ('OFFER', 'NEED');

-- CreateEnum
CREATE TYPE "ModerationActionKind" AS ENUM ('ARCHIVE');

-- CreateTable
CREATE TABLE "moderation_actions" (
    "id" TEXT NOT NULL,
    "adminUserId" TEXT NOT NULL,
    "adminEmail" TEXT NOT NULL,
    "entityKind" "ModerationEntityKind" NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" "ModerationActionKind" NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_actions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "moderation_actions_adminUserId_idx" ON "moderation_actions"("adminUserId");

-- CreateIndex
CREATE INDEX "moderation_actions_createdAt_idx" ON "moderation_actions"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "moderation_actions_entityKind_entityId_action_key" ON "moderation_actions"("entityKind", "entityId", "action");
