-- NU Digital Library — Hotfix Migration for Manual & Identified Book Ingestion RPCs
-- 1. Ensure unique constraint/index on authors (lower name) to prevent ON CONFLICT failures

CREATE UNIQUE INDEX IF NOT EXISTS idx_authors_lower_name ON public.authors (LOWER(TRIM(name)));

-- 2. FIX add_manual_book_to_library RPC
CREATE OR REPLACE FUNCTION public.add_manual_book_to_library(
  p_title TEXT,
  p_author_name TEXT,
  p_status public.book_status DEFAULT 'want_to_read',
  p_publication_year INTEGER DEFAULT NULL,
  p_cover_url TEXT DEFAULT NULL,
  p_read_at DATE DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID;
  v_book_id UUID;
  v_author_id UUID;
  v_entry_id UUID;
  v_trimmed_title TEXT;
  v_trimmed_author TEXT;
BEGIN
  -- 1. Authenticate caller
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- 2. Validate and trim title
  v_trimmed_title := TRIM(p_title);
  IF v_trimmed_title = '' OR v_trimmed_title IS NULL THEN
    RAISE EXCEPTION 'Book title is required';
  END IF;

  -- 3. Validate and trim author
  v_trimmed_author := TRIM(p_author_name);
  IF v_trimmed_author = '' OR v_trimmed_author IS NULL THEN
    RAISE EXCEPTION 'Author name is required';
  END IF;

  -- 4. Validate publication year
  IF p_publication_year IS NOT NULL AND (p_publication_year < 1000 OR p_publication_year > 2100) THEN
    RAISE EXCEPTION 'Publication year must be between 1000 and 2100';
  END IF;

  -- 5. Safe Author Lookup or Insertion
  SELECT id INTO v_author_id
  FROM public.authors
  WHERE LOWER(TRIM(name)) = LOWER(v_trimmed_author)
  LIMIT 1;

  IF v_author_id IS NULL THEN
    BEGIN
      INSERT INTO public.authors (name)
      VALUES (v_trimmed_author)
      RETURNING id INTO v_author_id;
    EXCEPTION WHEN unique_violation THEN
      SELECT id INTO v_author_id
      FROM public.authors
      WHERE LOWER(TRIM(name)) = LOWER(v_trimmed_author)
      LIMIT 1;
    END;
  END IF;

  -- 6. Create book record (manual source)
  INSERT INTO public.books (title, publication_year, cover_url, metadata_source)
  VALUES (v_trimmed_title, p_publication_year, p_cover_url, 'manual')
  RETURNING id INTO v_book_id;

  -- 7. Create book_authors relationship
  INSERT INTO public.book_authors (book_id, author_id, author_order)
  VALUES (v_book_id, v_author_id, 1)
  ON CONFLICT DO NOTHING;

  -- 8. Create user_library_entries row
  INSERT INTO public.user_library_entries (user_id, book_id, status, read_at)
  VALUES (v_user_id, v_book_id, p_status, p_read_at)
  RETURNING id INTO v_entry_id;

  RETURN v_entry_id;
END;
$$;

REVOKE ALL ON FUNCTION public.add_manual_book_to_library FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_manual_book_to_library TO authenticated;

-- 3. FIX add_identified_book_to_library RPC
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
  v_book_id UUID;
  v_author_id UUID;
  v_entry_id UUID;
  v_trimmed_title TEXT;
  v_trimmed_author TEXT;
  v_clean_isbn13 TEXT;
  v_created BOOLEAN := false;
  v_already_in_library BOOLEAN := false;
  v_existing_status public.book_status;
BEGIN
  -- 1. Authenticate caller
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- 2. Trim & validate title and author
  v_trimmed_title := TRIM(p_title);
  IF v_trimmed_title = '' OR v_trimmed_title IS NULL THEN
    RAISE EXCEPTION 'Book title is required';
  END IF;

  v_trimmed_author := TRIM(p_author_name);
  IF v_trimmed_author = '' OR v_trimmed_author IS NULL THEN
    RAISE EXCEPTION 'Author name is required';
  END IF;

  IF p_isbn_13 IS NOT NULL AND TRIM(p_isbn_13) <> '' THEN
    v_clean_isbn13 := REPLACE(REPLACE(TRIM(p_isbn_13), '-', ''), ' ', '');
  END IF;

  -- 3. Check for existing book in global books table by primary_isbn or (metadata_source, external_source_id)
  IF v_clean_isbn13 IS NOT NULL THEN
    SELECT id INTO v_book_id
    FROM public.books
    WHERE primary_isbn = v_clean_isbn13
    LIMIT 1;
  END IF;

  IF v_book_id IS NULL AND p_metadata_source IS NOT NULL AND p_external_source_id IS NOT NULL THEN
    SELECT id INTO v_book_id
    FROM public.books
    WHERE metadata_source = p_metadata_source AND external_source_id = p_external_source_id
    LIMIT 1;
  END IF;

  -- 4. If global book exists, update missing details if needed
  IF v_book_id IS NOT NULL THEN
    v_created := false;
    UPDATE public.books
    SET
      cover_url = COALESCE(cover_url, p_cover_url),
      cover_storage_path = COALESCE(cover_storage_path, p_cover_storage_path),
      cover_source = CASE WHEN cover_source = 'none' AND p_cover_source <> 'none' THEN p_cover_source ELSE cover_source END,
      description = COALESCE(description, p_description),
      publisher = COALESCE(publisher, p_publisher),
      publication_year = COALESCE(publication_year, p_publication_year),
      language = COALESCE(language, p_language),
      updated_at = NOW()
    WHERE id = v_book_id;
  ELSE
    -- 5. Create new global book record
    v_created := true;
    INSERT INTO public.books (
      title,
      description,
      cover_url,
      cover_storage_path,
      cover_source,
      publication_year,
      language,
      publisher,
      primary_isbn,
      metadata_source,
      external_source_id
    ) VALUES (
      v_trimmed_title,
      p_description,
      p_cover_url,
      p_cover_storage_path,
      p_cover_source,
      p_publication_year,
      p_language,
      p_publisher,
      v_clean_isbn13,
      COALESCE(p_metadata_source, 'manual'),
      p_external_source_id
    )
    RETURNING id INTO v_book_id;

    -- Lookup/create author
    SELECT id INTO v_author_id
    FROM public.authors
    WHERE LOWER(TRIM(name)) = LOWER(v_trimmed_author)
    LIMIT 1;

    IF v_author_id IS NULL THEN
      BEGIN
        INSERT INTO public.authors (name)
        VALUES (v_trimmed_author)
        RETURNING id INTO v_author_id;
      EXCEPTION WHEN unique_violation THEN
        SELECT id INTO v_author_id
        FROM public.authors
        WHERE LOWER(TRIM(name)) = LOWER(v_trimmed_author)
        LIMIT 1;
      END;
    END IF;

    -- Create book_authors link
    INSERT INTO public.book_authors (book_id, author_id, author_order)
    VALUES (v_book_id, v_author_id, 1)
    ON CONFLICT DO NOTHING;
  END IF;

  -- 6. Check for existing entry in user_library_entries
  SELECT id, status INTO v_entry_id, v_existing_status
  FROM public.user_library_entries
  WHERE user_id = v_user_id AND book_id = v_book_id
  LIMIT 1;

  IF v_entry_id IS NOT NULL THEN
    v_already_in_library := true;
    RETURN jsonb_build_object(
      'entryId', v_entry_id,
      'bookId', v_book_id,
      'created', v_created,
      'alreadyInLibrary', true,
      'existingStatus', v_existing_status
    );
  END IF;

  -- 7. Insert new user library entry
  INSERT INTO public.user_library_entries (user_id, book_id, status, read_at)
  VALUES (v_user_id, v_book_id, p_status, p_read_at)
  RETURNING id INTO v_entry_id;

  RETURN jsonb_build_object(
    'entryId', v_entry_id,
    'bookId', v_book_id,
    'created', v_created,
    'alreadyInLibrary', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.add_identified_book_to_library FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_identified_book_to_library TO authenticated;
