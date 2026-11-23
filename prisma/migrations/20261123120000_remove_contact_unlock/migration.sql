-- Remove the contact unlock feature. Contacts are now shared directly in
-- match results, so per-pair access records and the unlock quota no longer
-- exist.
DROP TABLE "match_access";

DROP TYPE "AccessType";
