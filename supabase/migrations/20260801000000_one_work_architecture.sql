-- NU Digital Library — One Work, One Library Entry Architecture Migration
-- Creates: works, work_titles, work_authors, author_aliases, work_external_identifiers,
--          edition_identifiers, user_owned_editions, potential_work_duplicates,
--          work_merge_audit, user_work_match_decisions
-- Modifies: books (adds work_id), user_library_entries (adds work_id, preferred_edition_id)
-- Creates: SQL normalization functions & atomic resolve_and_process_library_candidate RPC

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ============================================================
-- 1. SQL NORMALIZATION FUNCTIONS
-- ============================================================

-- Normalize title text (Unicode, Turkish diacritics, lowercase, punctuation removal, whitespace collapse)
CREATE OR REPLACE FUNCTION public.normalize_title_text(p_text TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_res TEXT;
  v_sub_idx INT;
BEGIN
  IF p_text IS NULL OR TRIM(p_text) = '' THEN
    RETURN '';
  END IF;

  v_res := TRIM(p_text);

  -- Strip subtitle after colon, hyphen, pipe if present
  v_sub_idx := POSITION(':' IN v_res);
  IF v_sub_idx > 1 THEN
    v_res := SUBSTRING(v_res FROM 1 FOR v_sub_idx - 1);
  END IF;

  -- Handle Turkish dotted/dotless I before lowercase
  v_res := REPLACE(REPLACE(v_res, 'İ', 'i'), 'I', 'ı');
  v_res := LOWER(v_res);

  -- Replace Turkish diacritics
  v_res := REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(v_res,
    'ç', 'c'), 'ğ', 'g'), 'ı', 'i'), 'ö', 'o'), 'ş', 's'), 'ü', 'u');

  -- Remove non-alphanumeric except space
  v_res := REGEXP_REPLACE(v_res, '[^a-z0-9\s]', ' ', 'g');

  -- Collapse whitespace
  v_res := TRIM(REGEXP_REPLACE(v_res, '\s+', ' ', 'g'));

  RETURN v_res;
END;
$$;

-- Normalize author name
CREATE OR REPLACE FUNCTION public.normalize_author_name(p_text TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_res TEXT;
BEGIN
  IF p_text IS NULL OR TRIM(p_text) = '' THEN
    RETURN '';
  END IF;

  v_res := TRIM(p_text);

  -- Turkish dotted/dotless I
  v_res := REPLACE(REPLACE(v_res, 'İ', 'i'), 'I', 'ı');
  v_res := LOWER(v_res);

  -- Replace diacritics
  v_res := REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(v_res,
    'ç', 'c'), 'ğ', 'g'), 'ı', 'i'), 'ö', 'o'), 'ş', 's'), 'ü', 'u');

  -- Replace dots from initials
  v_res := REPLACE(v_res, '.', ' ');

  -- Remove non-alphanumeric except space
  v_res := REGEXP_REPLACE(v_res, '[^a-z0-9\s]', ' ', 'g');

  -- Collapse whitespace
  v_res := TRIM(REGEXP_REPLACE(v_res, '\s+', ' ', 'g'));

  RETURN v_res;
END;
$$;

-- Clean ISBN
CREATE OR REPLACE FUNCTION public.clean_isbn(p_isbn TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_res TEXT;
BEGIN
  IF p_isbn IS NULL OR TRIM(p_isbn) = '' THEN
    RETURN NULL;
  END IF;

  v_res := UPPER(REGEXP_REPLACE(p_isbn, '[^0-9Xx]', '', 'g'));
  IF v_res = '' THEN
    RETURN NULL;
  END IF;
  RETURN v_res;
END;
$$;

-- Convert ISBN-10 to canonical ISBN-13
CREATE OR REPLACE FUNCTION public.isbn10_to_isbn13(p_isbn10 TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_clean TEXT;
  v_raw9 TEXT;
  v_sum INT := 0;
  v_i INT;
  v_digit INT;
  v_check INT;
BEGIN
  v_clean := public.clean_isbn(p_isbn10);
  IF v_clean IS NULL OR LENGTH(v_clean) <> 10 THEN
    RETURN NULL;
  END IF;

  v_raw9 := '978' || SUBSTRING(v_clean FROM 1 FOR 9);

  FOR v_i IN 1..12 LOOP
    v_digit := CAST(SUBSTRING(v_raw9 FROM v_i FOR 1) AS INT);
    IF v_i % 2 = 1 THEN
      v_sum := v_sum + v_digit;
    ELSE
      v_sum := v_sum + (v_digit * 3);
    END IF;
  END LOOP;

  v_check := (10 - (v_sum % 10)) % 10;
  RETURN v_raw9 || v_check::TEXT;
END;
$$;

-- Get canonical ISBN-13 identity
CREATE OR REPLACE FUNCTION public.get_canonical_isbn13(p_isbn TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_clean TEXT;
BEGIN
  v_clean := public.clean_isbn(p_isbn);
  IF v_clean IS NULL THEN
    RETURN NULL;
  END IF;

  IF LENGTH(v_clean) = 13 THEN
    RETURN v_clean;
  ELSIF LENGTH(v_clean) = 10 THEN
    RETURN public.isbn10_to_isbn13(v_clean);
  END IF;

  RETURN NULL;
END;
$$;

-- ============================================================
-- 2. NEW SCHEMA TABLES
-- ============================================================

-- WORKS TABLE
CREATE TABLE IF NOT EXISTS public.works (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_title TEXT NOT NULL,
  original_title TEXT,
  normalized_canonical_title TEXT NOT NULL,
  original_language TEXT,
  first_publication_year INTEGER,
  canonical_description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_works_canonical_title CHECK (TRIM(canonical_title) <> '')
);

CREATE INDEX IF NOT EXISTS idx_works_normalized_title ON public.works USING gin (normalized_canonical_title gin_trgm_ops);

-- WORK_TITLES TABLE
CREATE TABLE IF NOT EXISTS public.work_titles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  normalized_title TEXT NOT NULL,
  language TEXT,
  title_type TEXT NOT NULL DEFAULT 'alias',
  source TEXT,
  external_source_id TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_work_titles_work_norm UNIQUE (work_id, normalized_title)
);

CREATE INDEX IF NOT EXISTS idx_work_titles_work_id ON public.work_titles(work_id);
CREATE INDEX IF NOT EXISTS idx_work_titles_normalized ON public.work_titles USING gin (normalized_title gin_trgm_ops);

-- WORK_AUTHORS JUNCTION TABLE
CREATE TABLE IF NOT EXISTS public.work_authors (
  work_id UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.authors(id) ON DELETE CASCADE,
  author_order INTEGER NOT NULL DEFAULT 1,
  role TEXT NOT NULL DEFAULT 'author',
  PRIMARY KEY (work_id, author_id, role)
);

CREATE INDEX IF NOT EXISTS idx_work_authors_author_id ON public.work_authors(author_id);

-- AUTHOR_ALIASES TABLE
CREATE TABLE IF NOT EXISTS public.author_aliases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES public.authors(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  source TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_author_aliases_author_norm UNIQUE (author_id, normalized_name)
);

CREATE INDEX IF NOT EXISTS idx_author_aliases_author_id ON public.author_aliases(author_id);
CREATE INDEX IF NOT EXISTS idx_author_aliases_normalized ON public.author_aliases USING gin (normalized_name gin_trgm_ops);

-- WORK_EXTERNAL_IDENTIFIERS TABLE (Only trusted work-level IDs e.g. Open Library Work ID)
CREATE TABLE IF NOT EXISTS public.work_external_identifiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  identifier_type TEXT NOT NULL,
  identifier_value TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_work_ext_identifiers UNIQUE (source, identifier_type, identifier_value)
);

CREATE INDEX IF NOT EXISTS idx_work_ext_identifiers_work_id ON public.work_external_identifiers(work_id);

-- EDITION_IDENTIFIERS TABLE (ISBN-10, ISBN-13, Google Books Volume ID, Open Library Edition ID)
CREATE TABLE IF NOT EXISTS public.edition_identifiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  identifier_type TEXT NOT NULL,
  identifier_value TEXT NOT NULL,
  source TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_edition_identifiers_type_val UNIQUE (identifier_type, identifier_value)
);

CREATE INDEX IF NOT EXISTS idx_edition_identifiers_edition_id ON public.edition_identifiers(edition_id);

-- MODIFICATIONS TO EXISTING TABLES
ALTER TABLE public.books ADD COLUMN IF NOT EXISTS work_id UUID REFERENCES public.works(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_books_work_id ON public.books(work_id);

ALTER TABLE public.user_library_entries ADD COLUMN IF NOT EXISTS work_id UUID REFERENCES public.works(id) ON DELETE RESTRICT;
ALTER TABLE public.user_library_entries ADD COLUMN IF NOT EXISTS preferred_edition_id UUID REFERENCES public.books(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_user_library_entries_work_id ON public.user_library_entries(work_id);

-- USER_OWNED_EDITIONS TABLE
CREATE TABLE IF NOT EXISTS public.user_owned_editions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_library_entry_id UUID NOT NULL REFERENCES public.user_library_entries(id) ON DELETE CASCADE,
  edition_id UUID NOT NULL REFERENCES public.books(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL DEFAULT 1,
  acquisition_source TEXT,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_user_owned_editions_entry_ed UNIQUE (user_library_entry_id, edition_id)
);

-- AUDIT AND REVIEW TABLES
CREATE TABLE IF NOT EXISTS public.potential_work_duplicates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id_1 UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  work_id_2 UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  confidence_score NUMERIC(4,3) NOT NULL,
  match_reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.work_merge_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_work_id UUID NOT NULL,
  destination_work_id UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  affected_edition_ids JSONB NOT NULL DEFAULT '[]',
  affected_entry_ids JSONB NOT NULL DEFAULT '[]',
  preserved_status TEXT,
  preserved_read_at DATE,
  merge_evidence TEXT NOT NULL,
  performed_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_work_match_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  work_id_1 UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  work_id_2 UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  decision TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'user_ui',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_user_work_match_decisions UNIQUE (user_id, work_id_1, work_id_2)
);

-- ============================================================
-- 3. RLS POLICIES FOR NEW TABLES
-- ============================================================
ALTER TABLE public.works ENABLE ROW LEVEL SECURITY;
CREATE POLICY "works_select_authenticated" ON public.works FOR SELECT TO authenticated USING (true);

ALTER TABLE public.work_titles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "work_titles_select_authenticated" ON public.work_titles FOR SELECT TO authenticated USING (true);

ALTER TABLE public.work_authors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "work_authors_select_authenticated" ON public.work_authors FOR SELECT TO authenticated USING (true);

ALTER TABLE public.author_aliases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "author_aliases_select_authenticated" ON public.author_aliases FOR SELECT TO authenticated USING (true);

ALTER TABLE public.work_external_identifiers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "work_ext_identifiers_select_authenticated" ON public.work_external_identifiers FOR SELECT TO authenticated USING (true);

ALTER TABLE public.edition_identifiers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "edition_identifiers_select_authenticated" ON public.edition_identifiers FOR SELECT TO authenticated USING (true);

ALTER TABLE public.user_owned_editions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user_owned_editions_own" ON public.user_owned_editions FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_library_entries ule WHERE ule.id = user_library_entry_id AND ule.user_id = auth.uid()));

ALTER TABLE public.user_work_match_decisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user_work_match_decisions_own" ON public.user_work_match_decisions FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ============================================================
-- 4. ATOMIC TRANSACTIONAL INGESTION RPC
-- ============================================================
CREATE OR REPLACE FUNCTION public.resolve_and_process_library_candidate(
  p_candidate JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID;
  v_title TEXT;
  v_author_name TEXT;
  v_status public.book_status;
  v_norm_title TEXT;
  v_norm_author TEXT;
  v_raw_isbn TEXT;
  v_canon_isbn13 TEXT;
  v_pub_year INT;
  v_publisher TEXT;
  v_language TEXT;
  v_cover_url TEXT;
  v_meta_source TEXT;
  v_ext_source_id TEXT;
  v_lock_key BIGINT;
  v_work_id UUID;
  v_edition_id UUID;
  v_author_id UUID;
  v_entry_id UUID;
  v_existing_status public.book_status;
  v_created_work BOOLEAN := false;
  v_created_edition BOOLEAN := false;
  v_already_owned BOOLEAN := false;
  v_outcome TEXT;
BEGIN
  -- 1. Authenticate caller
  v_user_id := auth.uid();
  IF v_user_id IS NULL AND p_candidate->>'userId' IS NOT NULL THEN
    v_user_id := (p_candidate->>'userId')::UUID;
  END IF;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- 2. Extract & validate candidate fields
  v_title := TRIM(COALESCE(p_candidate->>'title', ''));
  IF v_title = '' THEN
    RETURN jsonb_build_object('success', false, 'outcome', 'rejected_invalid', 'error', 'Book title is required');
  END IF;

  v_author_name := TRIM(COALESCE(p_candidate->>'authorName', p_candidate->>'author_name', ''));
  IF v_author_name = '' THEN
    v_author_name := 'Unknown Author';
  END IF;

  v_status := COALESCE((p_candidate->>'status')::public.book_status, 'want_to_read');
  v_pub_year := (p_candidate->>'publicationYear')::INT;
  v_publisher := NULLIF(TRIM(COALESCE(p_candidate->>'publisher', '')), '');
  v_language := NULLIF(TRIM(COALESCE(p_candidate->>'language', '')), '');
  v_cover_url := NULLIF(TRIM(COALESCE(p_candidate->>'coverUrl', p_candidate->>'cover_url', '')), '');
  v_meta_source := COALESCE(NULLIF(TRIM(COALESCE(p_candidate->>'metadataSource', p_candidate->>'metadata_source', '')), ''), 'manual');
  v_ext_source_id := NULLIF(TRIM(COALESCE(p_candidate->>'externalSourceId', p_candidate->>'external_source_id', '')), '');

  v_raw_isbn := COALESCE(p_candidate->>'primaryIsbn', p_candidate->>'isbn13', p_candidate->>'isbn10');
  v_canon_isbn13 := public.get_canonical_isbn13(v_raw_isbn);

  v_norm_title := public.normalize_title_text(v_title);
  v_norm_author := public.normalize_author_name(v_author_name);

  -- 3. Acquire transaction-scoped advisory lock for concurrency safety (Mandatory Correction 8)
  v_lock_key := HASHTEXT('work_lock:' || v_norm_title || ':' || v_norm_author);
  PERFORM pg_advisory_xact_lock(v_lock_key);

  -- 4. Author Lookup / Insert
  SELECT id INTO v_author_id
  FROM public.authors
  WHERE LOWER(TRIM(name)) = LOWER(v_author_name)
     OR LOWER(TRIM(name)) = v_norm_author
  LIMIT 1;

  IF v_author_id IS NULL THEN
    BEGIN
      INSERT INTO public.authors (name) VALUES (v_author_name) RETURNING id INTO v_author_id;
    EXCEPTION WHEN unique_violation THEN
      SELECT id INTO v_author_id FROM public.authors WHERE LOWER(TRIM(name)) = LOWER(v_author_name) LIMIT 1;
    END;
  END IF;

  -- Add author alias if missing
  INSERT INTO public.author_aliases (author_id, name, normalized_name, is_verified)
  VALUES (v_author_id, v_author_name, v_norm_author, true)
  ON CONFLICT DO NOTHING;

  -- 5. Resolve Work Identity
  -- 5a. By ISBN in edition_identifiers
  IF v_canon_isbn13 IS NOT NULL THEN
    SELECT b.work_id, b.id INTO v_work_id, v_edition_id
    FROM public.edition_identifiers ei
    JOIN public.books b ON b.id = ei.edition_id
    WHERE ei.identifier_type = 'isbn_13' AND ei.identifier_value = v_canon_isbn13
    LIMIT 1;
  END IF;

  -- 5b. By Work Titles / Normalized Canonical Title + Author
  IF v_work_id IS NULL THEN
    SELECT w.id INTO v_work_id
    FROM public.works w
    JOIN public.work_authors wa ON wa.work_id = w.id
    WHERE wa.author_id = v_author_id
      AND (w.normalized_canonical_title = v_norm_title
           OR EXISTS (SELECT 1 FROM public.work_titles wt WHERE wt.work_id = w.id AND wt.normalized_title = v_norm_title))
    LIMIT 1;
  END IF;

  -- 5c. Create new Work if not found
  IF v_work_id IS NULL THEN
    v_created_work := true;
    INSERT INTO public.works (
      canonical_title,
      normalized_canonical_title,
      first_publication_year,
      original_language
    ) VALUES (
      v_title,
      v_norm_title,
      v_pub_year,
      v_language
    ) RETURNING id INTO v_work_id;

    -- Add canonical work title
    INSERT INTO public.work_titles (work_id, title, normalized_title, title_type, is_verified)
    VALUES (v_work_id, v_title, v_norm_title, 'canonical', true)
    ON CONFLICT DO NOTHING;

    -- Add work author
    INSERT INTO public.work_authors (work_id, author_id, author_order, role)
    VALUES (v_work_id, v_author_id, 1, 'author')
    ON CONFLICT DO NOTHING;

    -- Add Open Library Work ID if available
    IF v_meta_source = 'open_library' AND v_ext_source_id IS NOT NULL AND v_ext_source_id LIKE 'OL%W' THEN
      INSERT INTO public.work_external_identifiers (work_id, source, identifier_type, identifier_value)
      VALUES (v_work_id, 'open_library', 'open_library_work_id', v_ext_source_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  -- 6. Resolve Edition Identity
  IF v_edition_id IS NULL AND v_canon_isbn13 IS NOT NULL THEN
    SELECT id INTO v_edition_id
    FROM public.books
    WHERE work_id = v_work_id AND primary_isbn = v_canon_isbn13
    LIMIT 1;
  END IF;

  IF v_edition_id IS NULL THEN
    -- Try edition fingerprint match on (work_id, language, publisher, publication_year)
    SELECT id INTO v_edition_id
    FROM public.books
    WHERE work_id = v_work_id
      AND (v_language IS NULL OR language = v_language)
      AND (v_publisher IS NULL OR publisher = v_publisher)
      AND (v_pub_year IS NULL OR publication_year = v_pub_year)
    LIMIT 1;
  END IF;

  -- Create new Edition if needed
  IF v_edition_id IS NULL THEN
    v_created_edition := true;
    INSERT INTO public.books (
      work_id,
      title,
      cover_url,
      publication_year,
      language,
      publisher,
      primary_isbn,
      metadata_source,
      external_source_id
    ) VALUES (
      v_work_id,
      v_title,
      v_cover_url,
      v_pub_year,
      v_language,
      v_publisher,
      v_canon_isbn13,
      v_meta_source,
      v_ext_source_id
    ) RETURNING id INTO v_edition_id;

    INSERT INTO public.book_authors (book_id, author_id, author_order)
    VALUES (v_edition_id, v_author_id, 1)
    ON CONFLICT DO NOTHING;
  END IF;

  -- Add edition identifiers
  IF v_canon_isbn13 IS NOT NULL THEN
    INSERT INTO public.edition_identifiers (edition_id, identifier_type, identifier_value, source)
    VALUES (v_edition_id, 'isbn_13', v_canon_isbn13, v_meta_source)
    ON CONFLICT DO NOTHING;
  END IF;

  IF v_meta_source = 'google_books' AND v_ext_source_id IS NOT NULL THEN
    INSERT INTO public.edition_identifiers (edition_id, identifier_type, identifier_value, source)
    VALUES (v_edition_id, 'google_books_volume_id', v_ext_source_id, 'google_books')
    ON CONFLICT DO NOTHING;
  END IF;

  -- 7. User Library Entry & Owned Edition Creation
  SELECT id, status INTO v_entry_id, v_existing_status
  FROM public.user_library_entries
  WHERE user_id = v_user_id AND work_id = v_work_id
  LIMIT 1;

  IF v_entry_id IS NOT NULL THEN
    v_already_owned := true;

    -- Link owned edition if missing
    INSERT INTO public.user_owned_editions (user_library_entry_id, edition_id, quantity)
    VALUES (v_entry_id, v_edition_id, 1)
    ON CONFLICT DO NOTHING;

    -- Return appropriate outcome without changing status!
    v_outcome := CASE WHEN v_created_edition THEN 'linked_new_edition' ELSE 'already_in_library' END;

    RETURN jsonb_build_object(
      'success', true,
      'outcome', v_outcome,
      'entryId', v_entry_id,
      'workId', v_work_id,
      'editionId', v_edition_id,
      'alreadyInLibrary', true,
      'existingStatus', v_existing_status,
      'createdWork', v_created_work,
      'createdEdition', v_created_edition
    );
  END IF;

  -- Create User Library Entry
  INSERT INTO public.user_library_entries (user_id, work_id, book_id, preferred_edition_id, status)
  VALUES (v_user_id, v_work_id, v_edition_id, v_edition_id, v_status)
  RETURNING id INTO v_entry_id;

  -- Link Owned Edition
  INSERT INTO public.user_owned_editions (user_library_entry_id, edition_id, quantity)
  VALUES (v_entry_id, v_edition_id, 1)
  ON CONFLICT DO NOTHING;

  v_outcome := CASE WHEN v_created_work THEN 'added_new_work' ELSE 'already_owned_edition' END;

  RETURN jsonb_build_object(
    'success', true,
    'outcome', v_outcome,
    'entryId', v_entry_id,
    'workId', v_work_id,
    'editionId', v_edition_id,
    'alreadyInLibrary', false,
    'createdWork', v_created_work,
    'createdEdition', v_created_edition
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_and_process_library_candidate FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_and_process_library_candidate TO authenticated;
