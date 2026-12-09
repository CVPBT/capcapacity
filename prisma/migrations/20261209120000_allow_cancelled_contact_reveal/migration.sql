-- Cancelar uma introdução aceite mantém o registo histórico de que os
-- contactos chegaram a ser revelados (é o que permite avaliar o contacto mais
-- tarde). A constraint anterior só permitia contactRevealedAt com status
-- ACCEPTED, pelo que o cancelamento falhava com violação de check constraint.
ALTER TABLE "introductions"
  DROP CONSTRAINT "introductions_contact_after_acceptance_check";

ALTER TABLE "introductions"
  ADD CONSTRAINT "introductions_contact_after_acceptance_check"
  CHECK (
    "contactRevealedAt" IS NULL
    OR "status" IN ('ACCEPTED', 'CANCELLED')
  );
