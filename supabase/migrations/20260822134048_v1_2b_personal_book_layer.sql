-- NU Digital Library V1.2B — owner-private rating, notes, and quotes.

ALTER TABLE public.user_library_entries
  ADD COLUMN rating SMALLINT,
  ADD CONSTRAINT chk_user_library_entries_rating
    CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  ADD CONSTRAINT uq_user_library_entries_id_user UNIQUE (id, user_id);

CREATE TABLE public.library_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  entry_id UUID NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_library_notes_owned_entry
    FOREIGN KEY (entry_id, user_id)
    REFERENCES public.user_library_entries(id, user_id)
    ON DELETE CASCADE,
  CONSTRAINT chk_library_notes_body
    CHECK (BTRIM(body) <> '' AND CHAR_LENGTH(body) <= 10000)
);

CREATE INDEX idx_library_notes_entry_created
  ON public.library_notes (entry_id, created_at DESC);
CREATE INDEX idx_library_notes_user_entry
  ON public.library_notes (user_id, entry_id);

CREATE TRIGGER set_library_notes_updated_at
  BEFORE UPDATE ON public.library_notes
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE public.library_quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  entry_id UUID NOT NULL,
  quote_text TEXT NOT NULL,
  location TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_library_quotes_owned_entry
    FOREIGN KEY (entry_id, user_id)
    REFERENCES public.user_library_entries(id, user_id)
    ON DELETE CASCADE,
  CONSTRAINT chk_library_quotes_text
    CHECK (BTRIM(quote_text) <> '' AND CHAR_LENGTH(quote_text) <= 5000),
  CONSTRAINT chk_library_quotes_location
    CHECK (location IS NULL OR (BTRIM(location) <> '' AND CHAR_LENGTH(location) <= 200))
);

CREATE INDEX idx_library_quotes_entry_created
  ON public.library_quotes (entry_id, created_at DESC);
CREATE INDEX idx_library_quotes_user_entry
  ON public.library_quotes (user_id, entry_id);

CREATE TRIGGER set_library_quotes_updated_at
  BEFORE UPDATE ON public.library_quotes
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.library_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.library_quotes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "library_notes_select_own"
  ON public.library_notes FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "library_notes_insert_own"
  ON public.library_notes FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.user_library_entries AS entry
      WHERE entry.id = entry_id AND entry.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY "library_notes_update_own"
  ON public.library_notes FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.user_library_entries AS entry
      WHERE entry.id = entry_id AND entry.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY "library_notes_delete_own"
  ON public.library_notes FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "library_quotes_select_own"
  ON public.library_quotes FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "library_quotes_insert_own"
  ON public.library_quotes FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.user_library_entries AS entry
      WHERE entry.id = entry_id AND entry.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY "library_quotes_update_own"
  ON public.library_quotes FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.user_library_entries AS entry
      WHERE entry.id = entry_id AND entry.user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY "library_quotes_delete_own"
  ON public.library_quotes FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

REVOKE ALL ON TABLE public.library_notes FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.library_notes TO authenticated;
REVOKE ALL ON TABLE public.library_quotes FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.library_quotes TO authenticated;

-- Rating shares the library-entry row with public-safe metadata. Direct entry
-- reads are owner-only; public routes use the sanitized functions below so the
-- personal rating column can never be selected through a shared link.
DROP POLICY IF EXISTS "user_library_select_policy" ON public.user_library_entries;
DROP POLICY IF EXISTS "user_library_select_own" ON public.user_library_entries;
CREATE POLICY "user_library_select_own"
  ON public.user_library_entries FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

REVOKE SELECT ON TABLE public.user_library_entries FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_library_entries TO authenticated;

CREATE OR REPLACE FUNCTION public.get_public_library_entries(p_user_id UUID)
RETURNS TABLE (
  id UUID,
  user_id UUID,
  work_id UUID,
  status public.book_status,
  started_at DATE,
  read_at DATE,
  added_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  share_token UUID,
  is_shared BOOLEAN,
  book_id UUID,
  title TEXT,
  subtitle TEXT,
  description TEXT,
  cover_url TEXT,
  publication_year INTEGER,
  language TEXT,
  publisher TEXT,
  primary_isbn TEXT
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
  SELECT
    entry.id,
    entry.user_id,
    entry.work_id,
    entry.status,
    entry.started_at,
    entry.read_at,
    entry.added_at,
    entry.updated_at,
    entry.share_token,
    entry.is_shared,
    edition.id,
    edition.title,
    edition.subtitle,
    edition.description,
    edition.cover_url,
    edition.publication_year,
    edition.language,
    edition.publisher,
    edition.primary_isbn
  FROM public.user_library_entries AS entry
  JOIN public.books AS edition
    ON edition.id = COALESCE(entry.preferred_edition_id, entry.book_id)
  WHERE entry.user_id = p_user_id
    AND (
      (SELECT auth.uid()) = entry.user_id
      OR public.is_profile_public(entry.user_id) = TRUE
    )
  ORDER BY entry.added_at DESC;
$$;

-- A private-profile owner may still inspect their own route, and an explicitly
-- shared entry must remain readable even when the whole profile is private.
CREATE OR REPLACE FUNCTION public.get_public_shared_entry(p_token UUID)
RETURNS TABLE (
  id UUID,
  user_id UUID,
  work_id UUID,
  status public.book_status,
  started_at DATE,
  read_at DATE,
  added_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  share_token UUID,
  is_shared BOOLEAN,
  book_id UUID,
  title TEXT,
  subtitle TEXT,
  description TEXT,
  cover_url TEXT,
  publication_year INTEGER,
  language TEXT,
  publisher TEXT,
  primary_isbn TEXT
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
  SELECT
    entry.id,
    entry.user_id,
    entry.work_id,
    entry.status,
    entry.started_at,
    entry.read_at,
    entry.added_at,
    entry.updated_at,
    entry.share_token,
    entry.is_shared,
    edition.id,
    edition.title,
    edition.subtitle,
    edition.description,
    edition.cover_url,
    edition.publication_year,
    edition.language,
    edition.publisher,
    edition.primary_isbn
  FROM public.user_library_entries AS entry
  JOIN public.books AS edition
    ON edition.id = COALESCE(entry.preferred_edition_id, entry.book_id)
  WHERE (entry.share_token = p_token OR entry.id = p_token)
    AND (
      (SELECT auth.uid()) = entry.user_id
      OR entry.is_shared = TRUE
      OR public.is_profile_public(entry.user_id) = TRUE
    )
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_public_library_entries(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_shared_entry(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_library_entries(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_shared_entry(UUID) TO anon, authenticated;
