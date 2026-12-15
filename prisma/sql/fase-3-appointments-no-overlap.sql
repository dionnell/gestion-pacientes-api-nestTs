-- Fase 3 (Agenda): evita que un profesional tenga dos citas simultáneas.
--
-- Cómo aplicarlo:
--   1. npx prisma migrate dev --create-only --name appointments_no_overlap
--   2. Pegar este SQL en el archivo migration.sql que se generó
--   3. npx prisma migrate dev
--
-- Las citas canceladas o con "no asistió" no bloquean el horario.

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE appointments
  ADD CONSTRAINT appointments_ends_after_starts
  CHECK (ends_at > starts_at);

ALTER TABLE appointments
  ADD CONSTRAINT appointments_no_overlap
  EXCLUDE USING gist (
    professional_id WITH =,
    tstzrange(starts_at, ends_at) WITH &&
  )
  WHERE (status NOT IN ('CANCELLED', 'NO_SHOW'));
