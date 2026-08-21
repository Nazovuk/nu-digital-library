-- Migration: 20260821000000_cleanup_synthetic_descriptions.sql
-- Description: Cleans up synthetic bibliographic fallback strings in books table
-- and enforces genuine description validation in add_identified_book_to_library RPC.

-- 1. Deterministic cleanup of synthetic bibliographic descriptions in books table
UPDATE public.books
SET description = NULL
WHERE description ~ '^.+ - .+\s*\([^)]+,\s*\d{4}\)$'
   OR description = 'İnsan Sonrası - Rosi Braidotti (Kolektif Kitap, 2014)'
   OR description ILIKE 'no description'
   OR description ILIKE 'no synopsis'
   OR description ILIKE 'n/a';

-- 2. Update add_identified_book_to_library to reject synthetic descriptions
CREATE OR REPLACE FUNCTION public.add_identified_book_to_library(
  p_title TEXT,
  p_author_name TEXT,
  p_status public.book_status DEFAULT 'want_to_read',
  p_publication_year INTEGER DEFAULT NULL,
  p_cover_url TEXT DEFAULT NULL,
  p_cover_storage_path TEXT DEFAULT NULL,
  p_cover_source TEXT DEFAULT 'none',
  p_isbn_13 TEXT DEFAULT NULL,
  p_isbn_10 TEXT DEFAULT NULL,
  p_publisher TEXT DEFAULT NULL,
  p_language TEXT DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_metadata_source TEXT DEFAULT 'manual',
  p_external_source_id TEXT DEFAULT NULL,
  p_read_at DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID;
  v_title TEXT;
  v_author TEXT;
  v_status public.book_status;
  v_pub_year INTEGER;
  v_cover_url TEXT;
  v_publisher TEXT;
  v_language TEXT;
  v_description TEXT;
  v_read_at DATE;
  v_norm_title TEXT;
  v_norm_author TEXT;
  v_raw_isbn TEXT;
  v_clean_isbn13 TEXT;
  v_author_id UUID;
  v_work_id UUID;
  v_edition_id UUID;
  v_entry_id UUID;
  v_existing_status public.book_status;
  v_created_work BOOLEAN := FALSE;
  v_created_edition BOOLEAN := FALSE;
  v_created_entry BOOLEAN := FALSE;
  v_already_in_library BOOLEAN := FALSE;
  v_outcome TEXT := 'unknown';
  v_current_pref_isbn TEXT;
BEGIN
  -- 1. Authenticate caller
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- 2. Input Sanitation
  v_title := TRIM(p_title);
  IF v_title IS NULL OR v_title = '' THEN
    RAISE EXCEPTION 'Book title is required';
  END IF;

  v_author := TRIM(p_author_name);
  IF v_author IS NULL OR v_author = '' THEN
    v_author := 'Unknown Author';
  END IF;

  v_status := COALESCE(p_status, 'want_to_read');
  v_pub_year := p_publication_year;
  v_cover_url := NULLIF(TRIM(p_cover_url), '');
  -- Normalize bogus images.openlibrary.org to canonical covers.openlibrary.org
  IF v_cover_url LIKE '%images.openlibrary.org%' THEN
    v_cover_url := REPLACE(v_cover_url, 'images.openlibrary.org', 'covers.openlibrary.org');
  END IF;

  v_publisher := NULLIF(TRIM(p_publisher), '');
  v_language := NULLIF(TRIM(p_language), '');
  v_description := NULLIF(TRIM(p_description), '');

  -- Reject synthetic bibliographic summary strings and pseudo-descriptions
  IF v_description IS NOT NULL THEN
    IF v_description ~ '^.+ - .+\s*\([^)]+,\s*\d{4}\)$'
       OR v_description ~* '^(no description|no synopsis|n/a|none|unknown)$'
       OR (v_description ~* '^.+ by [^.\n]+$' AND LENGTH(v_description) < 80) THEN
      v_description := NULL;
    END IF;
  END IF;

  v_read_at := p_read_at;

  v_norm_title := public.normalize_title_for_matching(v_title);
  v_norm_author := LOWER(public.normalize_author_name(v_author));

  -- Process ISBN: Prefer p_isbn_13, fallback to p_isbn_10
  v_raw_isbn := COALESCE(NULLIF(TRIM(p_isbn_13), ''), NULLIF(TRIM(p_isbn_10), ''));
  IF v_raw_isbn IS NOT NULL THEN
    v_clean_isbn13 := public.get_canonical_isbn13(v_raw_isbn);
    IF v_clean_isbn13 IS NULL OR LENGTH(v_clean_isbn13) <> 13 THEN
      v_clean_isbn13 := public.clean_isbn(v_raw_isbn);
      IF LENGTH(v_clean_isbn13) <> 13 THEN
        v_clean_isbn13 := NULL;
      END IF;
    END IF;
  END IF;

  -- 3. Resolve Author
  SELECT id INTO v_author_id
  FROM public.authors
  WHERE LOWER(public.normalize_author_name(name)) = v_norm_author
  LIMIT 1;

  IF v_author_id IS NULL THEN
    BEGIN
      INSERT INTO public.authors (name)
      VALUES (v_author)
      RETURNING id INTO v_author_id;
    EXCEPTION WHEN unique_violation THEN
      SELECT id INTO v_author_id
      FROM public.authors
      WHERE LOWER(public.normalize_author_name(name)) = v_norm_author
      LIMIT 1;
    END;
  END IF;

  -- 4. Work Resolution Strategy
  -- Strategy A: Primary ISBN exact match
  IF v_clean_isbn13 IS NOT NULL THEN
    SELECT b.work_id, b.id INTO v_work_id, v_edition_id
    FROM public.books b
    WHERE b.primary_isbn = v_clean_isbn13
    LIMIT 1;

    IF v_work_id IS NULL THEN
      SELECT ei.edition_id, b.work_id INTO v_edition_id, v_work_id
      FROM public.edition_identifiers ei
      JOIN public.books b ON b.id = ei.edition_id
      WHERE ei.identifier_type = 'isbn_13' AND ei.identifier_value = v_clean_isbn13
      LIMIT 1;
    END IF;
  END IF;

  -- Strategy B: Normalized Work Title + Author match
  IF v_work_id IS NULL THEN
    SELECT w.id INTO v_work_id
    FROM public.works w
    JOIN public.work_authors wa ON wa.work_id = w.id
    WHERE w.normalized_canonical_title = v_norm_title
      AND wa.author_id = v_author_id
    LIMIT 1;

    IF v_work_id IS NOT NULL THEN
      -- Look for existing edition carrying the exact clean ISBN under this Work
      IF v_clean_isbn13 IS NOT NULL THEN
        SELECT id INTO v_edition_id
        FROM public.books
        WHERE work_id = v_work_id AND primary_isbn = v_clean_isbn13
        LIMIT 1;
      END IF;
    END IF;
  END IF;

  -- Create Work if not resolved
  IF v_work_id IS NULL THEN
    INSERT INTO public.works (canonical_title, normalized_canonical_title)
    VALUES (v_title, v_norm_title)
    RETURNING id INTO v_work_id;

    INSERT INTO public.work_titles (work_id, title, normalized_title, is_verified)
    VALUES (v_work_id, v_title, v_norm_title, TRUE);

    INSERT INTO public.work_authors (work_id, author_id, author_order)
    VALUES (v_work_id, v_author_id, 1);

    v_created_work := TRUE;
  END IF;

  -- 5. Edition Resolution & Creation
  IF v_edition_id IS NULL THEN
    INSERT INTO public.books (
      work_id,
      title,
      cover_url,
      publication_year,
      publisher,
      language,
      primary_isbn,
      description
    ) VALUES (
      v_work_id,
      v_title,
      v_cover_url,
      v_pub_year,
      v_publisher,
      v_language,
      v_clean_isbn13,
      v_description
    )
    RETURNING id INTO v_edition_id;

    IF v_clean_isbn13 IS NOT NULL THEN
      INSERT INTO public.edition_identifiers (edition_id, identifier_type, identifier_value)
      VALUES (v_edition_id, 'isbn_13', v_clean_isbn13)
      ON CONFLICT (identifier_type, identifier_value) DO NOTHING;
    END IF;

    v_created_edition := TRUE;
  ELSE
    -- Update existing edition: update cover_url if v_cover_url is provided, preserve existing if NULL
    UPDATE public.books
    SET
      primary_isbn = COALESCE(primary_isbn, v_clean_isbn13),
      cover_url = CASE
        WHEN v_cover_url IS NOT NULL AND v_cover_url <> '' THEN v_cover_url
        ELSE cover_url
      END,
      publisher = COALESCE(v_publisher, publisher),
      publication_year = COALESCE(v_pub_year, publication_year),
      language = COALESCE(v_language, language),
      description = COALESCE(v_description, description),
      updated_at = NOW()
    WHERE id = v_edition_id;
  END IF;

  -- 6. User Library Entry & Ownership Resolution
  SELECT id, status, preferred_edition_id INTO v_entry_id, v_existing_status, v_current_pref_isbn
  FROM public.user_library_entries
  WHERE user_id = v_user_id AND work_id = v_work_id
  LIMIT 1;

  IF v_entry_id IS NULL THEN
    INSERT INTO public.user_library_entries (
      user_id,
      work_id,
      book_id,
      preferred_edition_id,
      status,
      read_at
    ) VALUES (
      v_user_id,
      v_work_id,
      v_edition_id,
      v_edition_id,
      v_status,
      CASE WHEN v_status = 'read' THEN COALESCE(v_read_at, CURRENT_DATE) ELSE NULL END
    )
    RETURNING id INTO v_entry_id;

    v_created_entry := TRUE;
    v_outcome := 'added_new_work';
  ELSE
    v_already_in_library := TRUE;
    IF v_created_edition THEN
      v_outcome := 'existing_work_new_edition';
    ELSE
      v_outcome := 'already_in_library';
    END IF;

    UPDATE public.user_library_entries
    SET
      preferred_edition_id = CASE
        WHEN v_clean_isbn13 IS NOT NULL THEN v_edition_id
        ELSE COALESCE(preferred_edition_id, v_edition_id)
      END,
      book_id = CASE
        WHEN v_clean_isbn13 IS NOT NULL THEN v_edition_id
        ELSE COALESCE(book_id, v_edition_id)
      END,
      status = CASE WHEN v_existing_status = 'to_buy' AND v_status != 'to_buy' THEN v_status ELSE status END,
      read_at = CASE WHEN v_status = 'read' AND v_existing_status = 'to_buy' THEN COALESCE(v_read_at, CURRENT_DATE) ELSE read_at END,
      updated_at = NOW()
    WHERE id = v_entry_id;
  END IF;

  RETURN jsonb_build_object(
    'entryId', v_entry_id,
    'workId', v_work_id,
    'editionId', v_edition_id,
    'createdWork', v_created_work,
    'createdEdition', v_created_edition,
    'createdEntry', v_created_entry,
    'alreadyInLibrary', v_already_in_library,
    'existingStatus', v_existing_status,
    'outcome', v_outcome
  );
END;
$$;

REVOKE ALL ON FUNCTION public.add_identified_book_to_library FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_identified_book_to_library TO authenticated;
