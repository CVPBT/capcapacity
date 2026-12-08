-- Rename the free-text location to city and add an ISO 3166-2 region.
ALTER TABLE "company_profiles" RENAME COLUMN "location" TO "city";
ALTER TABLE "company_profiles" ADD COLUMN "region" TEXT;

-- The old lower(location) expression index is obsolete: search now filters by
-- exact ISO region code.
DROP INDEX IF EXISTS "company_profiles_location_lower_idx";
CREATE INDEX "company_profiles_region_idx" ON "company_profiles" ("region");

-- Backfill known Portuguese cities. The city may contain a country suffix
-- (e.g. "Porto, Portugal"), so only the first comma-separated segment is used.
UPDATE "company_profiles"
SET "region" = CASE lower(btrim(split_part("city", ',', 1)))
  WHEN 'aveiro' THEN 'PT-01'
  WHEN 'beja' THEN 'PT-02'
  WHEN 'braga' THEN 'PT-03'
  WHEN 'guimarães' THEN 'PT-03'
  WHEN 'guimaraes' THEN 'PT-03'
  WHEN 'barcelos' THEN 'PT-03'
  WHEN 'bragança' THEN 'PT-04'
  WHEN 'braganca' THEN 'PT-04'
  WHEN 'castelo branco' THEN 'PT-05'
  WHEN 'coimbra' THEN 'PT-06'
  WHEN 'évora' THEN 'PT-07'
  WHEN 'evora' THEN 'PT-07'
  WHEN 'faro' THEN 'PT-08'
  WHEN 'guarda' THEN 'PT-09'
  WHEN 'leiria' THEN 'PT-10'
  WHEN 'lisboa' THEN 'PT-11'
  WHEN 'portalegre' THEN 'PT-12'
  WHEN 'porto' THEN 'PT-13'
  WHEN 'maia' THEN 'PT-13'
  WHEN 'matosinhos' THEN 'PT-13'
  WHEN 'paços de ferreira' THEN 'PT-13'
  WHEN 'pacos de ferreira' THEN 'PT-13'
  WHEN 'vila nova de gaia' THEN 'PT-13'
  WHEN 'santarém' THEN 'PT-14'
  WHEN 'santarem' THEN 'PT-14'
  WHEN 'setúbal' THEN 'PT-15'
  WHEN 'setubal' THEN 'PT-15'
  WHEN 'viana do castelo' THEN 'PT-16'
  WHEN 'vila real' THEN 'PT-17'
  WHEN 'viseu' THEN 'PT-18'
  WHEN 'açores' THEN 'PT-20'
  WHEN 'acores' THEN 'PT-20'
  WHEN 'madeira' THEN 'PT-30'
  ELSE NULL
END
WHERE "region" IS NULL AND "city" IS NOT NULL;
