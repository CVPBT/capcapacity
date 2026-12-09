-- Certifications are company credentials, not listing attributes.
--
-- 1. Merge every listing-level `certifications` value into the owning
--    organization's metadata.
-- 2. Remove the attribute from offer/need JSON so the market can no longer
--    diverge from the company profile.
-- 3. Delete the category attribute definition and its old GIN indexes.

DO $$
DECLARE
  org RECORD;
  listing_certs text[];
  merged_certs text[];
  org_metadata jsonb;
BEGIN
  FOR org IN SELECT id, metadata FROM "organization" LOOP
    SELECT array_agg(DISTINCT cert ORDER BY cert)
    INTO listing_certs
    FROM (
      SELECT jsonb_array_elements_text(
        CASE
          WHEN jsonb_typeof(o."attributes"->'certifications') = 'array'
            THEN o."attributes"->'certifications'
          ELSE '[]'::jsonb
        END
      ) AS cert
      FROM "offers" o
      WHERE o."organizationId" = org.id

      UNION ALL

      SELECT jsonb_array_elements_text(
        CASE
          WHEN jsonb_typeof(n."attributes"->'certifications') = 'array'
            THEN n."attributes"->'certifications'
          ELSE '[]'::jsonb
        END
      ) AS cert
      FROM "needs" n
      WHERE n."organizationId" = org.id
    ) AS listing_values
    WHERE cert <> '';

    org_metadata := CASE
      WHEN org.metadata IS NULL OR btrim(org.metadata) = ''
        THEN '{}'::jsonb
      ELSE org.metadata::jsonb
    END;

    SELECT array_agg(DISTINCT cert.value ORDER BY cert.value)
    INTO merged_certs
    FROM unnest(
      COALESCE(listing_certs, '{}'::text[]) ||
      ARRAY(
        SELECT jsonb_array_elements_text(
          CASE
            WHEN jsonb_typeof(org_metadata->'certifications') = 'array'
              THEN org_metadata->'certifications'
            ELSE '[]'::jsonb
          END
        )
      )
    ) AS cert(value)
    WHERE cert.value <> '';

    IF merged_certs IS NOT NULL AND array_length(merged_certs, 1) > 0 THEN
      org_metadata := jsonb_set(
        org_metadata,
        '{certifications}',
        to_jsonb(merged_certs),
        true
      );

      UPDATE "organization"
      SET metadata = org_metadata::text
      WHERE id = org.id;
    END IF;
  END LOOP;
END $$;

UPDATE "offers"
SET "attributes" = "attributes" - 'certifications'
WHERE "attributes" ? 'certifications';

UPDATE "needs"
SET "attributes" = "attributes" - 'certifications'
WHERE "attributes" ? 'certifications';

DELETE FROM "attribute_definitions"
WHERE "key" = 'certifications';

DROP INDEX IF EXISTS "offers_certifications_gin_idx";
DROP INDEX IF EXISTS "needs_certifications_gin_idx";
