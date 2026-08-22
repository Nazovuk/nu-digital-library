-- NU Digital Library V1.2A — personal Categories and canonical Genres.
-- Categories belong to a user library entry. Genres belong to canonical Works.

CREATE OR REPLACE FUNCTION public.normalize_classification_name(p_name TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = ''
AS $$
  SELECT LOWER(REGEXP_REPLACE(BTRIM(p_name), '\s+', ' ', 'g'));
$$;

CREATE TABLE public.library_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_library_categories_name CHECK (
    BTRIM(name) <> '' AND CHAR_LENGTH(name) <= 60
  ),
  CONSTRAINT uq_library_categories_user_normalized UNIQUE (user_id, normalized_name)
);

CREATE INDEX idx_library_categories_user_name
  ON public.library_categories (user_id, normalized_name);

CREATE OR REPLACE FUNCTION public.handle_library_category_normalize()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.name := REGEXP_REPLACE(BTRIM(NEW.name), '\s+', ' ', 'g');
  NEW.normalized_name := public.normalize_classification_name(NEW.name);
  RETURN NEW;
END;
$$;

CREATE TRIGGER library_categories_normalize
  BEFORE INSERT OR UPDATE OF name ON public.library_categories
  FOR EACH ROW EXECUTE FUNCTION public.handle_library_category_normalize();

CREATE TRIGGER set_library_categories_updated_at
  BEFORE UPDATE ON public.library_categories
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE public.user_library_entry_categories (
  entry_id UUID NOT NULL REFERENCES public.user_library_entries(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.library_categories(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (entry_id, category_id)
);

CREATE INDEX idx_user_library_entry_categories_category
  ON public.user_library_entry_categories (category_id, entry_id);

CREATE TABLE public.genres (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_genres_name CHECK (BTRIM(name) <> '' AND CHAR_LENGTH(name) <= 80),
  CONSTRAINT uq_genres_normalized_name UNIQUE (normalized_name)
);

CREATE OR REPLACE FUNCTION public.handle_genre_normalize()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.name := REGEXP_REPLACE(BTRIM(NEW.name), '\s+', ' ', 'g');
  NEW.normalized_name := public.normalize_classification_name(NEW.name);
  RETURN NEW;
END;
$$;

CREATE TRIGGER genres_normalize
  BEFORE INSERT OR UPDATE OF name ON public.genres
  FOR EACH ROW EXECUTE FUNCTION public.handle_genre_normalize();

CREATE TRIGGER set_genres_updated_at
  BEFORE UPDATE ON public.genres
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE public.work_genres (
  work_id UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  genre_id UUID NOT NULL REFERENCES public.genres(id) ON DELETE CASCADE,
  source TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (work_id, genre_id),
  CONSTRAINT chk_work_genres_source CHECK (BTRIM(source) <> '')
);

CREATE INDEX idx_work_genres_genre_work ON public.work_genres (genre_id, work_id);

ALTER TABLE public.library_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_library_entry_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.genres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_genres ENABLE ROW LEVEL SECURITY;

CREATE POLICY "library_categories_select_own"
  ON public.library_categories FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "library_categories_insert_own"
  ON public.library_categories FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "library_categories_update_own"
  ON public.library_categories FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "library_categories_delete_own"
  ON public.library_categories FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "entry_categories_select_own"
  ON public.user_library_entry_categories FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_library_entries AS entry
      WHERE entry.id = entry_id AND entry.user_id = (SELECT auth.uid())
    )
    AND EXISTS (
      SELECT 1 FROM public.library_categories AS category
      WHERE category.id = category_id AND category.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "entry_categories_insert_own"
  ON public.user_library_entry_categories FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_library_entries AS entry
      WHERE entry.id = entry_id AND entry.user_id = (SELECT auth.uid())
    )
    AND EXISTS (
      SELECT 1 FROM public.library_categories AS category
      WHERE category.id = category_id AND category.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "entry_categories_delete_own"
  ON public.user_library_entry_categories FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_library_entries AS entry
      WHERE entry.id = entry_id AND entry.user_id = (SELECT auth.uid())
    )
    AND EXISTS (
      SELECT 1 FROM public.library_categories AS category
      WHERE category.id = category_id AND category.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "genres_readable"
  ON public.genres FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "work_genres_readable"
  ON public.work_genres FOR SELECT TO anon, authenticated
  USING (true);

REVOKE ALL ON TABLE public.library_categories FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.library_categories TO authenticated;

-- Required for the assignment policies' owner lookup on projects where new
-- public-schema tables are no longer auto-exposed to the Data API.
GRANT SELECT ON TABLE public.user_library_entries TO authenticated;

REVOKE ALL ON TABLE public.user_library_entry_categories FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.user_library_entry_categories TO authenticated;

REVOKE ALL ON TABLE public.genres FROM anon, authenticated;
GRANT SELECT ON TABLE public.genres TO anon, authenticated;

REVOKE ALL ON TABLE public.work_genres FROM anon, authenticated;
GRANT SELECT ON TABLE public.work_genres TO anon, authenticated;
