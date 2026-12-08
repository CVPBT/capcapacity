-- The per-request terms signature was replaced by an organization-level
-- contract. Contacts are still only revealed by the application when the
-- introduction is ACCEPTED and both organizations have an active contract, but
-- the old constraint no longer matches the domain: it required the legacy
-- fromTermsAcceptedAt/toTermsAcceptedAt columns to be filled.
ALTER TABLE "introductions"
  DROP CONSTRAINT "introductions_contact_after_terms_check";

ALTER TABLE "introductions"
  ADD CONSTRAINT "introductions_contact_after_acceptance_check"
  CHECK ("contactRevealedAt" IS NULL OR "status" = 'ACCEPTED');
