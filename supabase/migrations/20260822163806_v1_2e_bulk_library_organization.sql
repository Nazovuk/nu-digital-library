-- NU Digital Library V1.2E — atomic, owner-scoped bulk Library organization.
-- This function mutates personal Library Entries only. Canonical Works, editions,
-- Genres, metadata evidence, sharing, ratings and annotations are outside its inputs.

CREATE OR REPLACE FUNCTION public.bulk_organize_library_entries(
  p_entry_ids UUID[],
  p_action TEXT,
  p_category_id UUID DEFAULT NULL,
  p_status public.book_status DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_requested_count INTEGER;
  v_owned_count INTEGER;
  v_affected_count INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501';
  END IF;

  v_requested_count := COALESCE(CARDINALITY(p_entry_ids), 0);
  IF v_requested_count < 1 OR v_requested_count > 100 THEN
    RAISE EXCEPTION 'invalid_selection' USING ERRCODE = '22023';
  END IF;

  IF ARRAY_POSITION(p_entry_ids, NULL) IS NOT NULL
    OR (SELECT COUNT(DISTINCT entry_id) FROM UNNEST(p_entry_ids) AS entry_id) <> v_requested_count THEN
    RAISE EXCEPTION 'invalid_selection' USING ERRCODE = '22023';
  END IF;

  IF p_action NOT IN ('add_category', 'remove_category', 'change_status', 'delete') THEN
    RAISE EXCEPTION 'invalid_action' USING ERRCODE = '22023';
  END IF;

  SELECT COUNT(*)
  INTO v_owned_count
  FROM (
    SELECT entry.id
    FROM public.user_library_entries AS entry
    WHERE entry.id = ANY(p_entry_ids)
      AND entry.user_id = v_user_id
    FOR UPDATE
  ) AS owned_entries;

  IF v_owned_count <> v_requested_count THEN
    RAISE EXCEPTION 'invalid_selection' USING ERRCODE = '42501';
  END IF;

  IF p_action IN ('add_category', 'remove_category') THEN
    IF p_category_id IS NULL THEN
      RAISE EXCEPTION 'invalid_category' USING ERRCODE = '22023';
    END IF;

    PERFORM category.id
    FROM public.library_categories AS category
    WHERE category.id = p_category_id
      AND category.user_id = v_user_id
    FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'invalid_category' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF p_action = 'add_category' THEN
    INSERT INTO public.user_library_entry_categories (entry_id, category_id)
    SELECT entry_id, p_category_id
    FROM UNNEST(p_entry_ids) AS entry_id
    ON CONFLICT (entry_id, category_id) DO NOTHING;
    GET DIAGNOSTICS v_affected_count = ROW_COUNT;
  ELSIF p_action = 'remove_category' THEN
    DELETE FROM public.user_library_entry_categories AS assignment
    WHERE assignment.entry_id = ANY(p_entry_ids)
      AND assignment.category_id = p_category_id;
    GET DIAGNOSTICS v_affected_count = ROW_COUNT;
  ELSIF p_action = 'change_status' THEN
    IF p_status IS NULL THEN
      RAISE EXCEPTION 'invalid_status' USING ERRCODE = '22023';
    END IF;

    UPDATE public.user_library_entries AS entry
    SET status = p_status
    WHERE entry.id = ANY(p_entry_ids)
      AND entry.user_id = v_user_id
      AND entry.status IS DISTINCT FROM p_status;
    GET DIAGNOSTICS v_affected_count = ROW_COUNT;
  ELSE
    DELETE FROM public.user_library_entries AS entry
    WHERE entry.id = ANY(p_entry_ids)
      AND entry.user_id = v_user_id;
    GET DIAGNOSTICS v_affected_count = ROW_COUNT;
  END IF;

  RETURN JSONB_BUILD_OBJECT(
    'action', p_action,
    'affectedCount', v_affected_count
  );
END;
$$;

COMMENT ON FUNCTION public.bulk_organize_library_entries(UUID[], TEXT, UUID, public.book_status)
IS 'Atomically applies one owner-scoped bulk Category, status, or personal Library deletion action to 1-100 Library Entry IDs.';

REVOKE ALL ON FUNCTION public.bulk_organize_library_entries(UUID[], TEXT, UUID, public.book_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_organize_library_entries(UUID[], TEXT, UUID, public.book_status) TO authenticated;
