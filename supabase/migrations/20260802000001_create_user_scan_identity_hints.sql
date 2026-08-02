-- Migration: Scan-to-Library Identity Hints Table
-- Caches confirmed physical scan detections to user-confirmed work IDs for deterministic future bookshelf scanning

CREATE TABLE IF NOT EXISTS public.user_scan_identity_hints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  normalized_visible_text TEXT NOT NULL,
  normalized_title TEXT NOT NULL,
  normalized_author TEXT NOT NULL,
  work_id UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  edition_id UUID REFERENCES public.books(id) ON DELETE SET NULL,
  provider TEXT,
  provider_record_id TEXT,
  isbn13 TEXT,
  confirmation_count INT NOT NULL DEFAULT 1,
  last_confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT user_scan_hints_uniq UNIQUE (user_id, normalized_visible_text)
);

CREATE INDEX IF NOT EXISTS idx_user_scan_identity_hints_lookup 
  ON public.user_scan_identity_hints (user_id, normalized_visible_text);

CREATE INDEX IF NOT EXISTS idx_user_scan_identity_hints_work 
  ON public.user_scan_identity_hints (user_id, normalized_title, normalized_author);

-- Enable RLS
ALTER TABLE public.user_scan_identity_hints ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own scan identity hints"
  ON public.user_scan_identity_hints
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
