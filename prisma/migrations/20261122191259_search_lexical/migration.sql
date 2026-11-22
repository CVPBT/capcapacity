-- Pesquisa lexical (Fase 0): unaccent, pg_trgm, FTS pt-PT e índices de catálogo.
--
-- `unaccent()` é STABLE e não pode ser usado diretamente num índice. O wrapper
-- abaixo fixa o dicionário `unaccent` e declara a expressão IMMUTABLE, que é o
-- que o PostgreSQL exige para índices de expressão.
--
-- A migração é auto-contida: cria as extensões se não existirem e é segura de
-- aplicar numa base limpa ou numa base que já as tenha.

CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION public.immutable_unaccent(text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $function$
  SELECT public.unaccent('public.unaccent'::regdictionary, $1)
$function$;

COMMENT ON FUNCTION public.immutable_unaccent(text)
  IS 'Wrapper IMMUTABLE de unaccent, com o dicionário público fixo; usado em índices de pesquisa.';

-- FTS: título com peso A, descrição com peso B. A expressão tem de coincidir
-- com a usada em `src/server/modules/search/repository.ts`.
CREATE INDEX IF NOT EXISTS "offers_search_fts_idx"
  ON "offers" USING GIN (
    (
      setweight(to_tsvector('portuguese', public.immutable_unaccent(coalesce("title", ''))), 'A') ||
      setweight(to_tsvector('portuguese', public.immutable_unaccent(coalesce("description", ''))), 'B')
    )
  );

CREATE INDEX IF NOT EXISTS "needs_search_fts_idx"
  ON "needs" USING GIN (
    (
      setweight(to_tsvector('portuguese', public.immutable_unaccent(coalesce("title", ''))), 'A') ||
      setweight(to_tsvector('portuguese', public.immutable_unaccent(coalesce("description", ''))), 'B')
    )
  );

-- Trigram do título normalizado: fallback para gralhas e acentos.
CREATE INDEX IF NOT EXISTS "offers_title_trgm_idx"
  ON "offers" USING GIN (public.immutable_unaccent(lower("title")) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "needs_title_trgm_idx"
  ON "needs" USING GIN (public.immutable_unaccent(lower("title")) gin_trgm_ops);

-- Filtro e ordenação do mercado: status + categoria + data.
CREATE INDEX IF NOT EXISTS "offers_status_category_createdAt_idx"
  ON "offers" ("status", "categoryId", "createdAt" DESC, "id");

CREATE INDEX IF NOT EXISTS "needs_status_category_createdAt_idx"
  ON "needs" ("status", "categoryId", "createdAt" DESC, "id");
