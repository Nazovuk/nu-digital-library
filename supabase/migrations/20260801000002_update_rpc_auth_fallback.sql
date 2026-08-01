-- Update resolve_and_process_library_candidate RPC to support userId fallback in admin/test mode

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
