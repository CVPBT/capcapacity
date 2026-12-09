-- Soft delete for archived listings. The row and all relations (matches,
-- introductions, deals) are retained; queries for the company list exclude
-- rows with deletedAt set.
ALTER TABLE "offers" ADD COLUMN "deletedAt" TIMESTAMPTZ(3);
ALTER TABLE "needs" ADD COLUMN "deletedAt" TIMESTAMPTZ(3);
