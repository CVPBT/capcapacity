-- Data de publicação (Sprint 6 / Workstream C1).
--
-- `publishedAt` é a data em que a listagem ficou visível no mercado. Só as
-- linhas ACTIVE existentes são preenchidas; rascunhos/pausadas/arquivadas
-- mantêm NULL e recebem a data quando forem publicadas pelo serviço.
ALTER TABLE "needs" ADD COLUMN     "publishedAt" TIMESTAMPTZ(3);
ALTER TABLE "offers" ADD COLUMN     "publishedAt" TIMESTAMPTZ(3);

UPDATE "needs"
SET "publishedAt" = "createdAt"
WHERE "status" = 'ACTIVE' AND "publishedAt" IS NULL;

UPDATE "offers"
SET "publishedAt" = "createdAt"
WHERE "status" = 'ACTIVE' AND "publishedAt" IS NULL;

-- Ordenação "recentes" e paginação estável.
CREATE INDEX "needs_status_publishedAt_id_idx" ON "needs"("status", "publishedAt" DESC, "id");
CREATE INDEX "offers_status_publishedAt_id_idx" ON "offers"("status", "publishedAt" DESC, "id");

-- ─────────────────────────────────────────────────────────────
-- Índices de filtros JSONB (Workstream C5)
--
-- A migração usa CREATE INDEX (transacional) para o fluxo de
-- desenvolvimento. Em produção, com catálogo grande, criar os mesmos índices
-- com CREATE INDEX CONCURRENTLY num passo fora da transação da migração (ou
-- numa janela de manutenção); CONCURRENTLY não pode correr dentro da
-- transação que o Prisma Migrate abre.
-- ─────────────────────────────────────────────────────────────

-- Documento completo: suporta contenções `attributes @> '...'`.
CREATE INDEX "offers_attributes_gin_idx"
  ON "offers" USING GIN ("attributes" jsonb_path_ops);
CREATE INDEX "needs_attributes_gin_idx"
  ON "needs" USING GIN ("attributes" jsonb_path_ops);

-- Chaves de filtro mais comuns (tipo e disponibilidade).
CREATE INDEX "offers_production_type_idx"
  ON "offers" ((("attributes"->>'productionType')));
CREATE INDEX "needs_production_type_idx"
  ON "needs" ((("attributes"->>'productionType')));

CREATE INDEX "offers_storage_type_idx"
  ON "offers" ((("attributes"->>'storageType')));
CREATE INDEX "needs_storage_type_idx"
  ON "needs" ((("attributes"->>'storageType')));

CREATE INDEX "offers_equipment_type_idx"
  ON "offers" ((("attributes"->>'equipmentType')));
CREATE INDEX "needs_equipment_type_idx"
  ON "needs" ((("attributes"->>'equipmentType')));

CREATE INDEX "offers_availability_idx"
  ON "offers" ((("attributes"->>'availability')));
CREATE INDEX "needs_availability_idx"
  ON "needs" ((("attributes"->>'availability')));

CREATE INDEX "offers_temperature_controlled_idx"
  ON "offers" ((("attributes"->>'temperatureControlled')));
CREATE INDEX "needs_temperature_controlled_idx"
  ON "needs" ((("attributes"->>'temperatureControlled')));

-- Arrays: contenção por material/certificação numa chave específica.
CREATE INDEX "offers_materials_gin_idx"
  ON "offers" USING GIN ((("attributes"->'materials')) jsonb_path_ops);
CREATE INDEX "needs_materials_gin_idx"
  ON "needs" USING GIN ((("attributes"->'materials')) jsonb_path_ops);

CREATE INDEX "offers_certifications_gin_idx"
  ON "offers" USING GIN ((("attributes"->'certifications')) jsonb_path_ops);
CREATE INDEX "needs_certifications_gin_idx"
  ON "needs" USING GIN ((("attributes"->'certifications')) jsonb_path_ops);

-- Capacidade/área numérica. A expressão tem de coincidir com
-- `capacityValueSql` em src/server/modules/search/repository.ts.
CREATE INDEX "offers_capacity_value_idx" ON "offers" ((
  COALESCE(
    CASE
      WHEN jsonb_typeof("attributes"->'monthlyCapacity') = 'number'
        THEN ("attributes"->>'monthlyCapacity')::numeric
      WHEN ("attributes"->>'monthlyCapacity') ~ '^[0-9]+([.][0-9]+)?$'
        THEN ("attributes"->>'monthlyCapacity')::numeric
      ELSE NULL
    END,
    CASE
      WHEN jsonb_typeof("attributes"->'availableArea') = 'number'
        THEN ("attributes"->>'availableArea')::numeric
      WHEN ("attributes"->>'availableArea') ~ '^[0-9]+([.][0-9]+)?$'
        THEN ("attributes"->>'availableArea')::numeric
      ELSE NULL
    END,
    CASE
      WHEN jsonb_typeof("attributes"->'capacity') = 'number'
        THEN ("attributes"->>'capacity')::numeric
      WHEN ("attributes"->>'capacity') ~ '^[0-9]+([.][0-9]+)?$'
        THEN ("attributes"->>'capacity')::numeric
      ELSE NULL
    END,
    CASE
      WHEN jsonb_typeof("attributes"->'quantity') = 'number'
        THEN ("attributes"->>'quantity')::numeric
      WHEN ("attributes"->>'quantity') ~ '^[0-9]+([.][0-9]+)?$'
        THEN ("attributes"->>'quantity')::numeric
      ELSE NULL
    END,
    CASE
      WHEN jsonb_typeof("attributes"->'quantityAvailable') = 'number'
        THEN ("attributes"->>'quantityAvailable')::numeric
      WHEN ("attributes"->>'quantityAvailable') ~ '^[0-9]+([.][0-9]+)?$'
        THEN ("attributes"->>'quantityAvailable')::numeric
      ELSE NULL
    END,
    CASE
      WHEN jsonb_typeof("attributes"->'storageCapacity') = 'number'
        THEN ("attributes"->>'storageCapacity')::numeric
      WHEN ("attributes"->>'storageCapacity') ~ '^[0-9]+([.][0-9]+)?$'
        THEN ("attributes"->>'storageCapacity')::numeric
      ELSE NULL
    END,
    CASE
      WHEN jsonb_typeof("attributes"->'dailyCapacity') = 'number'
        THEN ("attributes"->>'dailyCapacity')::numeric
      WHEN ("attributes"->>'dailyCapacity') ~ '^[0-9]+([.][0-9]+)?$'
        THEN ("attributes"->>'dailyCapacity')::numeric
      ELSE NULL
    END
  )
));

CREATE INDEX "needs_capacity_value_idx" ON "needs" ((
  COALESCE(
    CASE
      WHEN jsonb_typeof("attributes"->'monthlyCapacity') = 'number'
        THEN ("attributes"->>'monthlyCapacity')::numeric
      WHEN ("attributes"->>'monthlyCapacity') ~ '^[0-9]+([.][0-9]+)?$'
        THEN ("attributes"->>'monthlyCapacity')::numeric
      ELSE NULL
    END,
    CASE
      WHEN jsonb_typeof("attributes"->'availableArea') = 'number'
        THEN ("attributes"->>'availableArea')::numeric
      WHEN ("attributes"->>'availableArea') ~ '^[0-9]+([.][0-9]+)?$'
        THEN ("attributes"->>'availableArea')::numeric
      ELSE NULL
    END,
    CASE
      WHEN jsonb_typeof("attributes"->'capacity') = 'number'
        THEN ("attributes"->>'capacity')::numeric
      WHEN ("attributes"->>'capacity') ~ '^[0-9]+([.][0-9]+)?$'
        THEN ("attributes"->>'capacity')::numeric
      ELSE NULL
    END,
    CASE
      WHEN jsonb_typeof("attributes"->'quantity') = 'number'
        THEN ("attributes"->>'quantity')::numeric
      WHEN ("attributes"->>'quantity') ~ '^[0-9]+([.][0-9]+)?$'
        THEN ("attributes"->>'quantity')::numeric
      ELSE NULL
    END,
    CASE
      WHEN jsonb_typeof("attributes"->'quantityAvailable') = 'number'
        THEN ("attributes"->>'quantityAvailable')::numeric
      WHEN ("attributes"->>'quantityAvailable') ~ '^[0-9]+([.][0-9]+)?$'
        THEN ("attributes"->>'quantityAvailable')::numeric
      ELSE NULL
    END,
    CASE
      WHEN jsonb_typeof("attributes"->'storageCapacity') = 'number'
        THEN ("attributes"->>'storageCapacity')::numeric
      WHEN ("attributes"->>'storageCapacity') ~ '^[0-9]+([.][0-9]+)?$'
        THEN ("attributes"->>'storageCapacity')::numeric
      ELSE NULL
    END,
    CASE
      WHEN jsonb_typeof("attributes"->'dailyCapacity') = 'number'
        THEN ("attributes"->>'dailyCapacity')::numeric
      WHEN ("attributes"->>'dailyCapacity') ~ '^[0-9]+([.][0-9]+)?$'
        THEN ("attributes"->>'dailyCapacity')::numeric
      ELSE NULL
    END
  )
));

-- Localização: o filtro compara lower(profile.location).
CREATE INDEX "company_profiles_location_lower_idx"
  ON "company_profiles" (lower("location"));
