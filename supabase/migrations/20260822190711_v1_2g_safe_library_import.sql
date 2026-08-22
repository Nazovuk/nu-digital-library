-- NU Digital Library V1.2G — safe JSON backup import.
-- A portable export is validated in the application, previewed without writes,
-- then imported atomically through this owner-derived boundary.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.library_import_text_identity(p_value TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT LOWER(REGEXP_REPLACE(BTRIM(COALESCE(p_value, '')), '\s+', ' ', 'g'));
$$;

CREATE OR REPLACE FUNCTION private.resolve_library_import_book(
  p_book JSONB,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_title TEXT;
  v_author TEXT;
  v_norm_title TEXT;
  v_norm_author TEXT;
  v_isbn13 TEXT;
  v_work_id UUID;
  v_edition_id UUID;
  v_entry_id UUID;
  v_candidate_count INTEGER := 0;
  v_has_changes BOOLEAN := FALSE;
  v_reason TEXT := 'new_book';
  v_status TEXT := 'new';
BEGIN
  IF p_user_id IS NULL OR p_user_id IS DISTINCT FROM (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'library_import_authentication_required' USING ERRCODE = '42501';
  END IF;

  IF jsonb_typeof(p_book) <> 'object'
     OR EXISTS (
       SELECT 1 FROM jsonb_object_keys(p_book) AS key
       WHERE key NOT IN (
         'sourceIndex', 'title', 'subtitle', 'authors', 'edition', 'status',
         'addedAt', 'startedAt', 'readAt', 'rating', 'categories', 'genres',
         'importedSharedState', 'notes', 'quotes'
       )
     ) THEN
    RAISE EXCEPTION 'library_import_invalid_book' USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_book->'authors') <> 'array'
     OR jsonb_array_length(p_book->'authors') < 1
     OR jsonb_array_length(p_book->'authors') > 20
     OR jsonb_typeof(p_book->'edition') <> 'object'
     OR jsonb_typeof(p_book->'categories') <> 'array'
     OR jsonb_array_length(p_book->'categories') > 100
     OR jsonb_typeof(p_book->'genres') <> 'array'
     OR jsonb_array_length(p_book->'genres') > 100
     OR jsonb_typeof(p_book->'notes') <> 'array'
     OR jsonb_array_length(p_book->'notes') > 100
     OR jsonb_typeof(p_book->'quotes') <> 'array'
     OR jsonb_array_length(p_book->'quotes') > 100
     OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_book->'edition') AS key WHERE key NOT IN ('isbn13','isbn10','publisher','publicationYear','language','description','coverUrl'))
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_book->'notes') AS note, jsonb_object_keys(note) AS key WHERE key NOT IN ('body','createdAt','updatedAt'))
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_book->'quotes') AS quote, jsonb_object_keys(quote) AS key WHERE key NOT IN ('text','location','createdAt','updatedAt')) THEN
    RAISE EXCEPTION 'library_import_invalid_structure' USING ERRCODE = '22023';
  END IF;

  v_title := REGEXP_REPLACE(BTRIM(COALESCE(p_book->>'title', '')), '\s+', ' ', 'g');
  v_author := REGEXP_REPLACE(BTRIM(COALESCE(p_book->'authors'->>0, '')), '\s+', ' ', 'g');
  IF v_title = '' OR CHAR_LENGTH(v_title) > 1000 OR v_author = '' OR CHAR_LENGTH(v_author) > 500 THEN
    RAISE EXCEPTION 'library_import_invalid_identity' USING ERRCODE = '22023';
  END IF;
  IF p_book->>'status' NOT IN ('read', 'reading', 'want_to_read', 'to_buy') THEN
    RAISE EXCEPTION 'library_import_invalid_status' USING ERRCODE = '22023';
  END IF;
  IF p_book->>'status' = 'read' AND NULLIF(p_book->>'readAt', '') IS NULL THEN
    RAISE EXCEPTION 'library_import_missing_read_date' USING ERRCODE = '22023';
  END IF;

  v_norm_title := public.normalize_title_text(v_title);
  v_norm_author := public.normalize_author_name(v_author);
  IF NULLIF(p_book->'edition'->>'isbn13', '') IS NOT NULL THEN
    v_isbn13 := public.get_canonical_isbn13(p_book->'edition'->>'isbn13');
    IF v_isbn13 IS NULL THEN
      RAISE EXCEPTION 'library_import_invalid_isbn' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_isbn13 IS NOT NULL THEN
    SELECT candidate.work_id, candidate.edition_id
    INTO v_work_id, v_edition_id
    FROM (
      SELECT book.work_id, book.id AS edition_id, 1 AS priority
      FROM public.books AS book
      WHERE book.primary_isbn = v_isbn13
      UNION ALL
      SELECT book.work_id, book.id AS edition_id, 2 AS priority
      FROM public.edition_identifiers AS identifier
      JOIN public.books AS book ON book.id = identifier.edition_id
      WHERE identifier.identifier_type = 'isbn_13'
        AND identifier.identifier_value = v_isbn13
    ) AS candidate
    ORDER BY candidate.priority, candidate.edition_id
    LIMIT 1;
    IF v_work_id IS NOT NULL THEN v_reason := 'exact_isbn'; END IF;
  ELSE
    SELECT COUNT(*)::INTEGER, (ARRAY_AGG(candidate.id ORDER BY candidate.id))[1]
    INTO v_candidate_count, v_work_id
    FROM (
      SELECT DISTINCT work.id
      FROM public.works AS work
      JOIN public.work_authors AS work_author ON work_author.work_id = work.id
      JOIN public.authors AS author ON author.id = work_author.author_id
      WHERE (
        work.normalized_canonical_title = v_norm_title
        OR EXISTS (
          SELECT 1 FROM public.work_titles AS work_title
          WHERE work_title.work_id = work.id AND work_title.normalized_title = v_norm_title
        )
      )
      AND public.normalize_author_name(author.name) = v_norm_author
    ) AS candidate;

    IF v_candidate_count > 1 THEN
      RETURN jsonb_build_object('status', 'review_required', 'reason', 'ambiguous_work');
    ELSIF v_candidate_count = 1 THEN
      v_reason := 'exact_title_author';
    ELSIF v_norm_author = public.normalize_author_name('Unknown Author')
      AND EXISTS (
        SELECT 1 FROM public.works AS work
        WHERE work.normalized_canonical_title = v_norm_title
           OR EXISTS (SELECT 1 FROM public.work_titles AS title WHERE title.work_id = work.id AND title.normalized_title = v_norm_title)
      ) THEN
      RETURN jsonb_build_object('status', 'review_required', 'reason', 'ambiguous_author');
    END IF;
  END IF;

  IF v_work_id IS NOT NULL THEN
    SELECT entry.id, COALESCE(entry.preferred_edition_id, entry.book_id)
    INTO v_entry_id, v_edition_id
    FROM public.user_library_entries AS entry
    WHERE entry.user_id = p_user_id AND entry.work_id = v_work_id
    LIMIT 1;

    IF v_entry_id IS NULL AND v_edition_id IS NULL THEN
      SELECT COUNT(*)::INTEGER, (ARRAY_AGG(book.id ORDER BY book.id))[1]
      INTO v_candidate_count, v_edition_id
      FROM public.books AS book
      WHERE book.work_id = v_work_id
        AND (NULLIF(p_book->'edition'->>'publisher', '') IS NULL OR private.library_import_text_identity(book.publisher) = private.library_import_text_identity(p_book->'edition'->>'publisher'))
        AND (NULLIF(p_book->'edition'->>'publicationYear', '') IS NULL OR book.publication_year = (p_book->'edition'->>'publicationYear')::INTEGER)
        AND (NULLIF(p_book->'edition'->>'language', '') IS NULL OR LOWER(COALESCE(book.language, '')) = LOWER(p_book->'edition'->>'language'));

      IF v_candidate_count = 0 THEN
        SELECT COUNT(*)::INTEGER, (ARRAY_AGG(book.id ORDER BY book.id))[1]
        INTO v_candidate_count, v_edition_id
        FROM public.books AS book
        WHERE book.work_id = v_work_id;
      END IF;
      IF v_candidate_count <> 1 THEN
        RETURN jsonb_build_object('status', 'review_required', 'reason', 'ambiguous_edition');
      END IF;
    END IF;
  END IF;

  IF v_entry_id IS NOT NULL THEN
    SELECT (
      (entry.started_at IS NULL AND NULLIF(p_book->>'startedAt', '') IS NOT NULL)
      OR (entry.read_at IS NULL AND NULLIF(p_book->>'readAt', '') IS NOT NULL)
      OR (entry.rating IS NULL AND NULLIF(p_book->>'rating', '') IS NOT NULL)
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(p_book->'categories') AS imported(name)
        WHERE NOT EXISTS (
          SELECT 1 FROM public.user_library_entry_categories AS assignment
          JOIN public.library_categories AS category ON category.id = assignment.category_id
          WHERE assignment.entry_id = entry.id
            AND category.user_id = p_user_id
            AND category.normalized_name = public.normalize_classification_name(imported.name)
        )
      )
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(p_book->'notes') AS imported(note)
        WHERE NOT EXISTS (
          SELECT 1 FROM public.library_notes AS note
          WHERE note.entry_id = entry.id AND note.user_id = p_user_id
            AND private.library_import_text_identity(note.body) = private.library_import_text_identity(imported.note->>'body')
            AND note.created_at = (imported.note->>'createdAt')::TIMESTAMPTZ
        )
      )
      OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(p_book->'quotes') AS imported(quote)
        WHERE NOT EXISTS (
          SELECT 1 FROM public.library_quotes AS quote
          WHERE quote.entry_id = entry.id AND quote.user_id = p_user_id
            AND private.library_import_text_identity(quote.quote_text) = private.library_import_text_identity(imported.quote->>'text')
            AND private.library_import_text_identity(quote.location) = private.library_import_text_identity(imported.quote->>'location')
            AND quote.created_at = (imported.quote->>'createdAt')::TIMESTAMPTZ
        )
      )
    ) INTO v_has_changes
    FROM public.user_library_entries AS entry
    WHERE entry.id = v_entry_id;

    v_status := CASE WHEN v_has_changes THEN 'merge' ELSE 'already_present' END;
  END IF;

  RETURN jsonb_build_object(
    'status', v_status,
    'reason', v_reason,
    'workId', v_work_id,
    'editionId', v_edition_id,
    'entryId', v_entry_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.preview_library_backup(p_books JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_book JSONB;
  v_resolution JSONB;
  v_items JSONB := '[]'::JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'library_import_authentication_required' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_books) <> 'array' OR jsonb_array_length(p_books) > 1000 THEN
    RAISE EXCEPTION 'library_import_invalid_batch' USING ERRCODE = '22023';
  END IF;

  FOR v_book IN SELECT value FROM jsonb_array_elements(p_books)
  LOOP
    v_resolution := private.resolve_library_import_book(v_book, v_user_id);
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'sourceIndex', (v_book->>'sourceIndex')::INTEGER,
      'title', v_book->>'title',
      'author', v_book->'authors'->>0,
      'isbn13', v_book->'edition'->>'isbn13',
      'status', v_resolution->>'status',
      'reason', v_resolution->>'reason',
      'importedSharedState', COALESCE((v_book->>'importedSharedState')::BOOLEAN, FALSE)
    ));
  END LOOP;
  RETURN v_items;
END;
$$;

CREATE OR REPLACE FUNCTION private.import_library_backup(p_books JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_book JSONB;
  v_resolution JSONB;
  v_add_result JSONB;
  v_status TEXT;
  v_work_id UUID;
  v_edition_id UUID;
  v_entry_id UUID;
  v_category_id UUID;
  v_author_id UUID;
  v_author_name TEXT;
  v_author_order INTEGER;
  v_item JSONB;
  v_items JSONB := '[]'::JSONB;
  v_changes INTEGER := 0;
  v_row_count INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'library_import_authentication_required' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_books) <> 'array' OR jsonb_array_length(p_books) > 1000 THEN
    RAISE EXCEPTION 'library_import_invalid_batch' USING ERRCODE = '22023';
  END IF;

  FOR v_book IN SELECT value FROM jsonb_array_elements(p_books)
  LOOP
    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(
        COALESCE(NULLIF(v_book->'edition'->>'isbn13', ''), public.normalize_title_text(v_book->>'title') || '|' || public.normalize_author_name(v_book->'authors'->>0)),
        0
      )
    );

    v_resolution := private.resolve_library_import_book(v_book, v_user_id);
    v_status := v_resolution->>'status';
    v_work_id := NULLIF(v_resolution->>'workId', '')::UUID;
    v_edition_id := NULLIF(v_resolution->>'editionId', '')::UUID;
    v_entry_id := NULLIF(v_resolution->>'entryId', '')::UUID;
    v_changes := 0;

    IF v_status = 'review_required' THEN
      v_items := v_items || jsonb_build_array(jsonb_build_object(
        'sourceIndex', (v_book->>'sourceIndex')::INTEGER,
        'title', v_book->>'title',
        'status', 'review_required'
      ));
      CONTINUE;
    END IF;

    IF v_entry_id IS NULL AND v_work_id IS NULL THEN
      SELECT public.add_identified_book_to_library(
        p_title => v_book->>'title',
        p_author_name => v_book->'authors'->>0,
        p_status => (v_book->>'status')::public.book_status,
        p_publication_year => NULLIF(v_book->'edition'->>'publicationYear', '')::INTEGER,
        p_cover_url => NULLIF(v_book->'edition'->>'coverUrl', ''),
        p_isbn_13 => NULLIF(v_book->'edition'->>'isbn13', ''),
        p_isbn_10 => NULLIF(v_book->'edition'->>'isbn10', ''),
        p_publisher => NULLIF(v_book->'edition'->>'publisher', ''),
        p_language => NULLIF(v_book->'edition'->>'language', ''),
        p_description => NULLIF(v_book->'edition'->>'description', ''),
        p_metadata_source => 'library_import_v1',
        p_read_at => NULLIF(v_book->>'readAt', '')::DATE
      ) INTO v_add_result;
      v_entry_id := (v_add_result->>'entryId')::UUID;
      v_work_id := (v_add_result->>'workId')::UUID;
      v_edition_id := (v_add_result->>'editionId')::UUID;
      v_status := CASE WHEN COALESCE((v_add_result->>'createdEntry')::BOOLEAN, FALSE) THEN 'new' ELSE 'merge' END;
    ELSIF v_entry_id IS NULL THEN
      INSERT INTO public.user_library_entries (
        user_id, work_id, book_id, preferred_edition_id, status, added_at, started_at, read_at, rating, is_shared
      ) VALUES (
        v_user_id, v_work_id, v_edition_id, v_edition_id,
        (v_book->>'status')::public.book_status,
        (v_book->>'addedAt')::TIMESTAMPTZ,
        NULLIF(v_book->>'startedAt', '')::DATE,
        NULLIF(v_book->>'readAt', '')::DATE,
        NULLIF(v_book->>'rating', '')::SMALLINT,
        FALSE
      ) RETURNING id INTO v_entry_id;
      v_status := 'new';
    END IF;

    IF v_status = 'new' THEN
      UPDATE public.user_library_entries
      SET added_at = (v_book->>'addedAt')::TIMESTAMPTZ,
          started_at = NULLIF(v_book->>'startedAt', '')::DATE,
          read_at = NULLIF(v_book->>'readAt', '')::DATE,
          rating = NULLIF(v_book->>'rating', '')::SMALLINT,
          is_shared = FALSE
      WHERE id = v_entry_id AND user_id = v_user_id;
      UPDATE public.books
      SET subtitle = COALESCE(subtitle, NULLIF(v_book->>'subtitle', ''))
      WHERE id = v_edition_id;
      v_changes := v_changes + 1;
    ELSE
      UPDATE public.user_library_entries
      SET started_at = COALESCE(started_at, NULLIF(v_book->>'startedAt', '')::DATE),
          read_at = COALESCE(read_at, NULLIF(v_book->>'readAt', '')::DATE),
          rating = COALESCE(rating, NULLIF(v_book->>'rating', '')::SMALLINT)
      WHERE id = v_entry_id AND user_id = v_user_id
        AND (
          (started_at IS NULL AND NULLIF(v_book->>'startedAt', '') IS NOT NULL)
          OR (read_at IS NULL AND NULLIF(v_book->>'readAt', '') IS NOT NULL)
          OR (rating IS NULL AND NULLIF(v_book->>'rating', '') IS NOT NULL)
        );
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_changes := v_changes + v_row_count;
    END IF;

    IF v_status = 'new' THEN
      FOR v_author_name, v_author_order IN
        SELECT value, ordinality::INTEGER FROM jsonb_array_elements_text(v_book->'authors') WITH ORDINALITY
      LOOP
        SELECT author.id INTO v_author_id
        FROM public.authors AS author
        WHERE public.normalize_author_name(author.name) = public.normalize_author_name(v_author_name)
        ORDER BY author.id LIMIT 1;
        IF v_author_id IS NULL THEN
          INSERT INTO public.authors (name) VALUES (v_author_name) RETURNING id INTO v_author_id;
        END IF;
        INSERT INTO public.work_authors (work_id, author_id, author_order)
        VALUES (v_work_id, v_author_id, v_author_order)
        ON CONFLICT DO NOTHING;
      END LOOP;
    END IF;

    FOR v_author_name IN SELECT value FROM jsonb_array_elements_text(v_book->'categories')
    LOOP
      INSERT INTO public.library_categories (user_id, name, normalized_name)
      VALUES (v_user_id, v_author_name, public.normalize_classification_name(v_author_name))
      ON CONFLICT (user_id, normalized_name) DO UPDATE SET name = public.library_categories.name
      RETURNING id INTO v_category_id;
      INSERT INTO public.user_library_entry_categories (entry_id, category_id)
      VALUES (v_entry_id, v_category_id)
      ON CONFLICT DO NOTHING;
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_changes := v_changes + v_row_count;
    END LOOP;

    FOR v_item IN SELECT value FROM jsonb_array_elements(v_book->'notes')
    LOOP
      INSERT INTO public.library_notes (user_id, entry_id, body, created_at, updated_at)
      SELECT v_user_id, v_entry_id, v_item->>'body', (v_item->>'createdAt')::TIMESTAMPTZ, (v_item->>'updatedAt')::TIMESTAMPTZ
      WHERE NOT EXISTS (
        SELECT 1 FROM public.library_notes AS note
        WHERE note.user_id = v_user_id AND note.entry_id = v_entry_id
          AND private.library_import_text_identity(note.body) = private.library_import_text_identity(v_item->>'body')
          AND note.created_at = (v_item->>'createdAt')::TIMESTAMPTZ
      );
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_changes := v_changes + v_row_count;
    END LOOP;

    FOR v_item IN SELECT value FROM jsonb_array_elements(v_book->'quotes')
    LOOP
      INSERT INTO public.library_quotes (user_id, entry_id, quote_text, location, created_at, updated_at)
      SELECT v_user_id, v_entry_id, v_item->>'text', NULLIF(v_item->>'location', ''), (v_item->>'createdAt')::TIMESTAMPTZ, (v_item->>'updatedAt')::TIMESTAMPTZ
      WHERE NOT EXISTS (
        SELECT 1 FROM public.library_quotes AS quote
        WHERE quote.user_id = v_user_id AND quote.entry_id = v_entry_id
          AND private.library_import_text_identity(quote.quote_text) = private.library_import_text_identity(v_item->>'text')
          AND private.library_import_text_identity(quote.location) = private.library_import_text_identity(v_item->>'location')
          AND quote.created_at = (v_item->>'createdAt')::TIMESTAMPTZ
      );
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_changes := v_changes + v_row_count;
    END LOOP;

    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'sourceIndex', (v_book->>'sourceIndex')::INTEGER,
      'title', v_book->>'title',
      'status', CASE
        WHEN v_status = 'new' THEN 'imported'
        WHEN v_changes > 0 THEN 'merged'
        ELSE 'already_present'
      END
    ));
  END LOOP;

  RETURN jsonb_build_object('items', v_items);
END;
$$;

CREATE OR REPLACE FUNCTION public.import_library_backup(p_books JSONB)
RETURNS JSONB
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT private.import_library_backup(p_books);
$$;

REVOKE ALL ON FUNCTION private.library_import_text_identity(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.resolve_library_import_book(JSONB, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.import_library_backup(JSONB) FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;
GRANT EXECUTE ON FUNCTION private.resolve_library_import_book(JSONB, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION private.import_library_backup(JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.preview_library_backup(JSONB) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.import_library_backup(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.preview_library_backup(JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.import_library_backup(JSONB) TO authenticated;
