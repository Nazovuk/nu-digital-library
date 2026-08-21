-- Migration: 20260821010000_add_started_at_to_user_library_entries.sql
-- Description: Add started_at column to public.user_library_entries to separate reading start date from reading completion date.

ALTER TABLE public.user_library_entries
  ADD COLUMN IF NOT EXISTS started_at DATE;

COMMENT ON COLUMN public.user_library_entries.started_at IS 'Date when the user started reading the book (used when status is reading or preserved after read)';
COMMENT ON COLUMN public.user_library_entries.read_at IS 'Date when the user finished reading the book (used when status is read)';
