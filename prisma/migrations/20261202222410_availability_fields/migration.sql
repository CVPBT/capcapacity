-- CreateEnum
CREATE TYPE "AvailabilityType" AS ENUM ('IMMEDIATE', 'LEAD_TIME', 'FROM_DATE', 'ON_REQUEST');

-- AlterTable
ALTER TABLE "needs" ADD COLUMN     "availabilityNote" TEXT,
ADD COLUMN     "availabilityType" "AvailabilityType",
ADD COLUMN     "availableFrom" DATE,
ADD COLUMN     "availableUntil" DATE,
ADD COLUMN     "leadTimeDays" INTEGER;

-- AlterTable
ALTER TABLE "offers" ADD COLUMN     "availabilityNote" TEXT,
ADD COLUMN     "availabilityType" "AvailabilityType",
ADD COLUMN     "availableFrom" DATE,
ADD COLUMN     "availableUntil" DATE,
ADD COLUMN     "leadTimeDays" INTEGER;

-- Migrar a disponibilidade que vivia em attributes.availability.
UPDATE "offers"
SET
  "availabilityType" = CASE "attributes"->>'availability'
    WHEN 'Imediata' THEN 'IMMEDIATE'::"AvailabilityType"
    WHEN '2 semanas' THEN 'LEAD_TIME'::"AvailabilityType"
    WHEN '1 mês' THEN 'LEAD_TIME'::"AvailabilityType"
    WHEN 'Sob consulta' THEN 'ON_REQUEST'::"AvailabilityType"
    ELSE 'ON_REQUEST'::"AvailabilityType"
  END,
  "leadTimeDays" = CASE "attributes"->>'availability'
    WHEN '2 semanas' THEN 14
    WHEN '1 mês' THEN 30
    ELSE NULL
  END,
  "availabilityNote" = CASE
    WHEN "attributes"->>'availability' IN ('Imediata', '2 semanas', '1 mês', 'Sob consulta') THEN NULL
    ELSE NULLIF(trim("attributes"->>'availability'), '')
  END
WHERE "attributes" ? 'availability'
  AND NULLIF(trim("attributes"->>'availability'), '') IS NOT NULL;

UPDATE "needs"
SET
  "availabilityType" = CASE "attributes"->>'availability'
    WHEN 'Imediata' THEN 'IMMEDIATE'::"AvailabilityType"
    WHEN '2 semanas' THEN 'LEAD_TIME'::"AvailabilityType"
    WHEN '1 mês' THEN 'LEAD_TIME'::"AvailabilityType"
    WHEN 'Sob consulta' THEN 'ON_REQUEST'::"AvailabilityType"
    ELSE 'ON_REQUEST'::"AvailabilityType"
  END,
  "leadTimeDays" = CASE "attributes"->>'availability'
    WHEN '2 semanas' THEN 14
    WHEN '1 mês' THEN 30
    ELSE NULL
  END,
  "availabilityNote" = CASE
    WHEN "attributes"->>'availability' IN ('Imediata', '2 semanas', '1 mês', 'Sob consulta') THEN NULL
    ELSE NULLIF(trim("attributes"->>'availability'), '')
  END
WHERE "attributes" ? 'availability'
  AND NULLIF(trim("attributes"->>'availability'), '') IS NOT NULL;

UPDATE "offers"
SET "attributes" = "attributes" - 'availability'
WHERE "attributes" ? 'availability';

UPDATE "needs"
SET "attributes" = "attributes" - 'availability'
WHERE "attributes" ? 'availability';

DELETE FROM "attribute_definitions" WHERE "key" = 'availability';
