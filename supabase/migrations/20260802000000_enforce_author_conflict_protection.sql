-- Migration: Hard Author-Conflict Protection for Library Candidate Resolution
-- Enforces invariant: different normalized authors + no trusted identity evidence = never auto-link to existing work

CREATE OR REPLACE FUNCTION public.classify_library_candidate(
  p_candidate JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := NULL;
  v_title TEXT := NULL;
  v_author_name TEXT := NULL;
  v_norm_title TEXT := NULL;
  v_norm_author TEXT := NULL;
  v_raw_isbn TEXT := NULL;
  v_canon_isbn13 TEXT := NULL;
  v_work_id UUID := NULL;
  v_edition_id UUID := NULL;
  v_author_id UUID := NULL;
  v_entry_id UUID := NULL;
  v_existing_status public.book_status := NULL;
  v_classification TEXT := NULL;
  v_author_conflict BOOLEAN := FALSE;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL AND p_candidate->>'userId' IS NOT NULL THEN
    v_user_id := (p_candidate->>'userId')::UUID;
  END IF;

  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('outcome', 'rejected_invalid', 'isMutating', false, 'error', 'Authentication required');
  END IF;

  v_title := TRIM(COALESCE(p_candidate->>'title', ''));
  IF v_title = '' THEN
    RETURN jsonb_build_object('outcome', 'rejected_invalid', 'isMutating', false, 'error', 'Book title is required');
  END IF;

  v_author_name := TRIM(COALESCE(p_candidate->>'authorName', p_candidate->>'author_name', ''));
  IF v_author_name = '' THEN
    v_author_name := 'Unknown Author';
  END IF;

  v_raw_isbn := COALESCE(p_candidate->>'primaryIsbn', p_candidate->>'isbn13', p_candidate->>'isbn10');
  v_canon_isbn13 := public.get_canonical_isbn13(v_raw_isbn);

  v_norm_title := public.normalize_title_text(v_title);
  v_norm_author := public.normalize_author_name(v_author_name);

  -- Author Lookup
  SELECT id INTO v_author_id
  FROM public.authors
  WHERE LOWER(TRIM(name)) = LOWER(v_author_name)
     OR LOWER(TRIM(name)) = v_norm_author
  LIMIT 1;

  -- 1. Trusted Resolution by exact ISBN-13
  IF v_canon_isbn13 IS NOT NULL THEN
    SELECT b.work_id, b.id INTO v_work_id, v_edition_id
    FROM public.edition_identifiers ei
    JOIN public.books b ON b.id = ei.edition_id
    WHERE ei.identifier_type = 'isbn_13' AND ei.identifier_value = v_canon_isbn13
    LIMIT 1;
  END IF;

  -- 2. Title & Author Resolution (requires author match!)
  IF v_work_id IS NULL AND v_author_id IS NOT NULL THEN
    SELECT w.id INTO v_work_id
    FROM public.works w
    JOIN public.work_authors wa ON wa.work_id = w.id
    WHERE wa.author_id = v_author_id
      AND (w.normalized_canonical_title = v_norm_title
           OR EXISTS (SELECT 1 FROM public.work_titles wt WHERE wt.work_id = w.id AND wt.normalized_title = v_norm_title))
    LIMIT 1;
  END IF;

  -- Hard Invariant: If a work was matched without trusted ISBN, verify author compatibility
  IF v_work_id IS NOT NULL AND v_canon_isbn13 IS NULL THEN
    IF v_author_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.work_authors wa WHERE wa.work_id = v_work_id AND wa.author_id = v_author_id
      ) THEN
        v_author_conflict := TRUE;
        v_work_id := NULL;
        v_edition_id := NULL;
      END IF;
    END IF;
  END IF;

  -- Classify Outcome
  IF v_work_id IS NULL THEN
    v_classification := 'added_new_work';
  ELSE
    SELECT id, status INTO v_entry_id, v_existing_status
    FROM public.user_library_entries
    WHERE user_id = v_user_id AND work_id = v_work_id
    LIMIT 1;

    IF v_entry_id IS NOT NULL THEN
      IF v_edition_id IS NOT NULL THEN
        v_classification := 'already_owned_edition';
      ELSE
        v_classification := 'already_in_library';
      END IF;
    ELSE
      v_classification := 'linked_new_edition';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'outcome', v_classification,
    'isMutating', false,
    'workId', v_work_id,
    'editionId', v_edition_id,
    'existingEntryId', v_entry_id,
    'existingStatus', v_existing_status,
    'authorConflict', v_author_conflict
  );
END;
$$;


CREATE OR REPLACE FUNCTION public.resolve_and_process_library_candidate(
  p_candidate JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  -- Explicit initialization to prevent variable leakage across iterations
  v_user_id UUID := NULL;
  v_title TEXT := NULL;
  v_author_name TEXT := NULL;
  v_norm_title TEXT := NULL;
  v_norm_author TEXT := NULL;
  v_status public.book_status := 'want_to_read'::public.book_status;
  v_read_at DATE := NULL;
  v_pub_year INT := NULL;
  v_publisher TEXT := NULL;
  v_language TEXT := NULL;
  v_cover_url TEXT := NULL;
  v_description TEXT := NULL;
  v_raw_isbn TEXT := NULL;
  v_canon_isbn13 TEXT := NULL;
  v_ingestion_source TEXT := 'manual';
  v_confirmation_token TEXT := NULL;
  v_request_id TEXT := NULL;

  v_work_id UUID := NULL;
  v_edition_id UUID := NULL;
  v_author_id UUID := NULL;
  v_entry_id UUID := NULL;

  v_created_work BOOLEAN := FALSE;
  v_created_edition BOOLEAN := FALSE;
  v_created_entry BOOLEAN := FALSE;
  v_already_in_library BOOLEAN := FALSE;
  v_author_conflict BOOLEAN := FALSE;
  v_existing_status public.book_status := NULL;
  v_outcome TEXT := NULL;
BEGIN
  -- Authenticate caller
  v_user_id := auth.uid();
  IF v_user_id IS NULL AND p_candidate->>'userId' IS NOT NULL THEN
    v_user_id := (p_candidate->>'userId')::UUID;
  END IF;

  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'outcome', 'rejected_invalid', 'error', 'Authentication required');
  END IF;

  -- Extract candidate fields
  v_title := TRIM(COALESCE(p_candidate->>'title', ''));
  IF v_title = '' THEN
    RETURN jsonb_build_object('success', false, 'outcome', 'rejected_invalid', 'error', 'Book title is required');
  END IF;

  v_author_name := TRIM(COALESCE(p_candidate->>'authorName', p_candidate->>'author_name', ''));
  IF v_author_name = '' THEN
    v_author_name := 'Unknown Author';
  END IF;

  v_status := COALESCE((p_candidate->>'status')::public.book_status, 'want_to_read'::public.book_status);
  IF p_candidate->>'readAt' IS NOT NULL AND p_candidate->>'readAt' != '' THEN
    v_read_at := (p_candidate->>'readAt')::DATE;
  END IF;

  v_pub_year := (p_candidate->>'publicationYear')::INT;
  v_publisher := NULLIF(TRIM(COALESCE(p_candidate->>'publisher', '')), '');
  v_language := NULLIF(TRIM(COALESCE(p_candidate->>'language', '')), '');
  v_cover_url := NULLIF(TRIM(COALESCE(p_candidate->>'coverUrl', p_candidate->>'cover_url', '')), '');
  v_description := NULLIF(TRIM(COALESCE(p_candidate->>'description', '')), '');

  v_ingestion_source := COALESCE(p_candidate->>'ingestionSource', p_candidate->>'ingestion_source', 'manual');
  v_confirmation_token := COALESCE(p_candidate->>'userConfirmationToken', p_candidate->>'user_confirmation_token', '');
  v_request_id := COALESCE(p_candidate->>'requestId', p_candidate->>'request_id', 'req_' || replace(gen_random_uuid()::text, '-', ''));

  -- Server-Side Token Guard for Bookshelf Scan
  IF v_ingestion_source = 'bookshelf_scan' AND (v_confirmation_token IS NULL OR NOT (v_confirmation_token LIKE 'CONFIRM_PROCESS_BOOKSHELF_%')) THEN
    RETURN jsonb_build_object(
      'success', false,
      'outcome', 'rejected_invalid',
      'error', 'EXPLICIT_CONFIRMATION_REQUIRED: Bookshelf candidate persistence requires an explicit user confirmation token.',
      'requestId', v_request_id
    );
  END IF;

  v_raw_isbn := COALESCE(p_candidate->>'primaryIsbn', p_candidate->>'isbn13', p_candidate->>'isbn10');
  v_canon_isbn13 := public.get_canonical_isbn13(v_raw_isbn);

  v_norm_title := public.normalize_title_text(v_title);
  v_norm_author := public.normalize_author_name(v_author_name);

  -- Advisory Lock for Concurrency Safety
  PERFORM pg_advisory_xact_lock(hashtext('work_lock:' || v_norm_title || ':' || v_norm_author));

  -- 1. Author Resolution
  SELECT id INTO v_author_id
  FROM public.authors
  WHERE LOWER(TRIM(name)) = LOWER(v_author_name)
     OR LOWER(TRIM(name)) = v_norm_author
  LIMIT 1;

  IF v_author_id IS NULL THEN
    INSERT INTO public.authors (name)
    VALUES (v_author_name)
    RETURNING id INTO v_author_id;

    INSERT INTO public.author_aliases (author_id, name, normalized_name, source, is_verified)
    VALUES (v_author_id, v_author_name, v_norm_author, 'system', TRUE);
  END IF;

  -- 2. Work Resolution by ISBN
  IF v_canon_isbn13 IS NOT NULL THEN
    SELECT b.work_id, b.id INTO v_work_id, v_edition_id
    FROM public.edition_identifiers ei
    JOIN public.books b ON b.id = ei.edition_id
    WHERE ei.identifier_type = 'isbn_13' AND ei.identifier_value = v_canon_isbn13
    LIMIT 1;
  END IF;

  -- 3. Work Resolution by Title & Author
  IF v_work_id IS NULL AND v_author_id IS NOT NULL THEN
    SELECT w.id INTO v_work_id
    FROM public.works w
    JOIN public.work_authors wa ON wa.work_id = w.id
    WHERE wa.author_id = v_author_id
      AND (w.normalized_canonical_title = v_norm_title
           OR EXISTS (SELECT 1 FROM public.work_titles wt WHERE wt.work_id = w.id AND wt.normalized_title = v_norm_title))
    LIMIT 1;
  END IF;

  -- HARD AUTHOR CONFLICT INVARIANT:
  -- If v_work_id was resolved without trusted ISBN evidence, verify author compatibility
  IF v_work_id IS NOT NULL AND v_canon_isbn13 IS NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.work_authors wa WHERE wa.work_id = v_work_id AND wa.author_id = v_author_id
    ) THEN
      v_author_conflict := TRUE;
      v_work_id := NULL;
      v_edition_id := NULL;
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

  -- 4. Edition (Book) Resolution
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
      v_canon_isbn13,
      v_description
    )
    RETURNING id INTO v_edition_id;

    IF v_canon_isbn13 IS NOT NULL THEN
      INSERT INTO public.edition_identifiers (edition_id, identifier_type, identifier_value)
      VALUES (v_edition_id, 'isbn_13', v_canon_isbn13)
      ON CONFLICT (identifier_type, identifier_value) DO NOTHING;
    END IF;

    v_created_edition := TRUE;
  END IF;

  -- 5. User Library Entry & Ownership Resolution
  SELECT id, status INTO v_entry_id, v_existing_status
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
      v_outcome := 'linked_new_edition';
    ELSE
      v_outcome := 'already_in_library';
    END IF;

    IF v_existing_status = 'to_buy' AND v_status != 'to_buy' THEN
      UPDATE public.user_library_entries
      SET status = v_status,
          read_at = CASE WHEN v_status = 'read' THEN COALESCE(v_read_at, CURRENT_DATE) ELSE read_at END,
          updated_at = NOW()
      WHERE id = v_entry_id;
    END IF;
  END IF;

  -- Insert owned edition linkage using correct edition_id column
  INSERT INTO public.user_owned_editions (user_library_entry_id, edition_id, acquisition_source)
  VALUES (v_entry_id, v_edition_id, v_ingestion_source)
  ON CONFLICT (user_library_entry_id, edition_id) DO NOTHING;

  RETURN jsonb_build_object(
    'success', true,
    'outcome', v_outcome,
    'workId', v_work_id,
    'editionId', v_edition_id,
    'entryId', v_entry_id,
    'createdWork', v_created_work,
    'createdEdition', v_created_edition,
    'createdEntry', v_created_entry,
    'alreadyInLibrary', v_already_in_library,
    'authorConflictDetected', v_author_conflict,
    'existingStatus', v_existing_status,
    'requestId', v_request_id
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object(
    'success', false,
    'outcome', 'failed',
    'error', SQLERRM,
    'requestId', v_request_id
  );
END;
$$;
