-- Cancelar uma introdução aceite mantém o registo histórico de que os
-- contactos chegaram a ser revelados (é o que permite avaliar o contacto mais
-- tarde). A constraint anterior só permitia contactRevealedAt com status
-- ACCEPTED, pelo que o cancelamento falhava com violação de check constraint.
ALTER TABLE "introductions"
  DROP CONSTRAINT IF EXISTS "introductions_contact_after_acceptance_check";

ALTER TABLE "introductions"
  ADD CONSTRAINT "introductions_contact_after_acceptance_check"
  CHECK (
    "contactRevealedAt" IS NULL
    -- `status::text` evita validar o literal do enum antes de a migração
    -- seguinte adicionar o valor CANCELLED.
    OR "status"::text IN ('ACCEPTED', 'CANCELLED')
  );
