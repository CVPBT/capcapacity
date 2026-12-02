-- Slice 21: apresentação configurável por atributo.
-- Migração aditiva: apenas novas colunas nullable ou com default.
ALTER TABLE "attribute_definitions"
ADD COLUMN "group" TEXT,
ADD COLUMN "helpText" TEXT,
ADD COLUMN "placeholder" TEXT,
ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "showWhen" JSONB,
ADD COLUMN "offerLabel" TEXT,
ADD COLUMN "needLabel" TEXT;
