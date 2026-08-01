-- Pure Read-Only Candidate Classification Function for Preflight Review
-- MUST NEVER INSERT, UPDATE, OR DELETE ANY DATABASE ROW.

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
  v_user_id UUID;
  v_title TEXT;
  v_author_name TEXT;
  v_norm_title TEXT;
  v_norm_author TEXT;
  v_raw_isbn TEXT;
  v_canon_isbn13 TEXT;
  v_publisher TEXT;
  v_pub_year INT;
  v_language TEXT;
  v_work_id UUID;
  v_edition_id UUID;
  v_author_id UUID;
  v_entry_id UUID;
  v_existing_status public.book_status;
  v_classification TEXT;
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
    RETURN jsonb_build_object('outcome', 'invalid_candidate', 'isMutating', false, 'error', 'Book title is required');
  END IF;

  v_author_name := TRIM(COALESCE(p_candidate->>'authorName', p_candidate->>'author_name', ''));
  IF v_author_name = '' THEN
    v_author_name := 'Unknown Author';
  END IF;

  v_pub_year := (p_candidate->>'publicationYear')::INT;
  v_publisher := NULLIF(TRIM(COALESCE(p_candidate->>'publisher', '')), '');
  v_language := NULLIF(TRIM(COALESCE(p_candidate->>'language', '')), '');

  v_raw_isbn := COALESCE(p_candidate->>'primaryIsbn', p_candidate->>'isbn13', p_candidate->>'isbn10');
  v_canon_isbn13 := public.get_canonical_isbn13(v_raw_isbn);

  v_norm_title := public.normalize_title_text(v_title);
  v_norm_author := public.normalize_author_name(v_author_name);

  -- 3. Author Lookup (Read-Only)
  SELECT id INTO v_author_id
  FROM public.authors
  WHERE LOWER(TRIM(name)) = LOWER(v_author_name)
     OR LOWER(TRIM(name)) = v_norm_author
  LIMIT 1;

  -- 4. Work Resolution (Read-Only)
  IF v_canon_isbn13 IS NOT NULL THEN
    SELECT b.work_id, b.id INTO v_work_id, v_edition_id
    FROM public.edition_identifiers ei
    JOIN public.books b ON b.id = ei.edition_id
    WHERE ei.identifier_type = 'isbn_13' AND ei.identifier_value = v_canon_isbn13
    LIMIT 1;
  END IF;

  IF v_work_id IS NULL AND v_author_id IS NOT NULL THEN
    SELECT w.id INTO v_work_id
    FROM public.works w
    JOIN public.work_authors wa ON wa.work_id = w.id
    WHERE wa.author_id = v_author_id
      AND (w.normalized_canonical_title = v_norm_title
           OR EXISTS (SELECT 1 FROM public.work_titles wt WHERE wt.work_id = w.id AND wt.normalized_title = v_norm_title))
    LIMIT 1;
  END IF;

  -- 5. Classification
  IF v_work_id IS NULL THEN
    v_classification := 'new_work';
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
      v_classification := 'existing_work_new_edition';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'outcome', v_classification,
    'isMutating', false,
    'workId', v_work_id,
    'editionId', v_edition_id,
    'existingEntryId', v_entry_id,
    'existingStatus', v_existing_status
  );
END;
$$;
