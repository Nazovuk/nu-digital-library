-- NU Digital Library — Enforce Unique Work Constraint
-- Applied after backfill and deterministic consolidation verify 0 null work_ids and 0 duplicate user-work pairs.

ALTER TABLE public.user_library_entries
  ALTER COLUMN work_id SET NOT NULL;

ALTER TABLE public.books
  ALTER COLUMN work_id SET NOT NULL;

ALTER TABLE public.user_library_entries
  ADD CONSTRAINT uq_user_library_user_work UNIQUE (user_id, work_id);
