-- NU Digital Library V1.2D — truthful canonical metadata enrichment.
-- Provider lookups remain server-side. This migration adds private, append-only
-- evidence and one atomic service-only persistence boundary.

CREATE TABLE public.metadata_enrichment_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE,
  book_id UUID REFERENCES public.books(id) ON DELETE CASCADE,
  field_name TEXT NOT NULL,
  canonical_value TEXT NOT NULL,
  source_provider TEXT NOT NULL,
  provider_record_id TEXT NOT NULL,
  source_url TEXT,
  source_value TEXT,
  confidence TEXT NOT NULL,
  mapping_strategy TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_metadata_enrichment_field CHECK (
    field_name IN (
      'subtitle',
      'description',
      'publisher',
      'publication_year',
      'language',
      'cover_url',
      'genre'
    )
  ),
  CONSTRAINT chk_metadata_enrichment_value CHECK (
    BTRIM(canonical_value) <> '' AND CHAR_LENGTH(canonical_value) <= 4000
  ),
  CONSTRAINT chk_metadata_enrichment_provider CHECK (
    BTRIM(source_provider) <> '' AND CHAR_LENGTH(source_provider) <= 80
  ),
  CONSTRAINT chk_metadata_enrichment_provider_id CHECK (
    BTRIM(provider_record_id) <> '' AND CHAR_LENGTH(provider_record_id) <= 500
  ),
  CONSTRAINT chk_metadata_enrichment_confidence CHECK (
    confidence IN ('high', 'medium', 'low')
  )
);

CREATE INDEX idx_metadata_enrichment_evidence_work
  ON public.metadata_enrichment_evidence (work_id, created_at DESC);
CREATE INDEX idx_metadata_enrichment_evidence_book
  ON public.metadata_enrichment_evidence (book_id, field_name)
  WHERE book_id IS NOT NULL;
CREATE UNIQUE INDEX uq_metadata_enrichment_evidence_identity
  ON public.metadata_enrichment_evidence (
    work_id,
    COALESCE(book_id, '00000000-0000-0000-0000-000000000000'::UUID),
    field_name,
    source_provider,
    provider_record_id,
    canonical_value
  );

ALTER TABLE public.metadata_enrichment_evidence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.metadata_enrichment_evidence FROM PUBLIC, anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.metadata_enrichment_evidence FROM service_role;
GRANT SELECT, INSERT ON TABLE public.metadata_enrichment_evidence TO service_role;

CREATE OR REPLACE FUNCTION public.apply_library_metadata_enrichment(
  p_user_id UUID,
  p_entry_id UUID,
  p_expected_book_id UUID,
  p_expected_work_id UUID,
  p_subtitle TEXT DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_publisher TEXT DEFAULT NULL,
  p_publication_year INTEGER DEFAULT NULL,
  p_language TEXT DEFAULT NULL,
  p_cover_url TEXT DEFAULT NULL,
  p_cover_storage_path TEXT DEFAULT NULL,
  p_field_evidence JSONB DEFAULT '[]'::JSONB,
  p_genres JSONB DEFAULT '[]'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_entry RECORD;
  v_book RECORD;
  v_changed_fields TEXT[] := ARRAY[]::TEXT[];
  v_genres_added INTEGER := 0;
  v_genre JSONB;
  v_evidence JSONB;
  v_genre_id UUID;
  v_genre_name TEXT;
  v_source_provider TEXT;
  v_inserted INTEGER;
  v_current_description_is_weak BOOLEAN;
  v_current_cover_is_protected BOOLEAN;
  v_new_cover_is_valid BOOLEAN;
BEGIN
  IF p_user_id IS NULL OR p_entry_id IS NULL OR p_expected_book_id IS NULL OR p_expected_work_id IS NULL THEN
    RAISE EXCEPTION 'Invalid enrichment identity' USING ERRCODE = '22023';
  END IF;

  SELECT
    entry.id,
    entry.user_id,
    entry.work_id,
    entry.book_id,
    entry.preferred_edition_id
  INTO v_entry
  FROM public.user_library_entries AS entry
  WHERE entry.id = p_entry_id
    AND entry.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Library entry not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_entry.work_id <> p_expected_work_id
    OR COALESCE(v_entry.preferred_edition_id, v_entry.book_id) <> p_expected_book_id THEN
    RAISE EXCEPTION 'Canonical enrichment identity changed' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_book
  FROM public.books AS book
  WHERE book.id = p_expected_book_id
    AND book.work_id = p_expected_work_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Preferred edition not found' USING ERRCODE = 'P0002';
  END IF;

  v_current_description_is_weak :=
    NULLIF(BTRIM(COALESCE(v_book.description, '')), '') IS NULL
    OR BTRIM(v_book.description) ~* '^.+ - .+\s*\([^)]+,\s*\d{4}\)$'
    OR (BTRIM(v_book.description) ~* '^.+ by [^.\n]+$' AND CHAR_LENGTH(BTRIM(v_book.description)) < 80)
    OR BTRIM(v_book.description) ~* '^(no description|no synopsis|n/a|none|unknown)$';

  v_current_cover_is_protected :=
    NULLIF(BTRIM(COALESCE(v_book.cover_storage_path, '')), '') IS NOT NULL
    OR COALESCE(v_book.cover_source, '') ~* '(user|upload)'
    OR (
      COALESCE(v_book.cover_url, '') ~ '^https://'
      AND COALESCE(v_book.cover_url, '') !~* '(placeholder|no[_-]?cover|images\.openlibrary\.org)'
    );

  v_new_cover_is_valid := COALESCE(p_cover_url, '') ~
    '^https://[a-z0-9.-]+\.supabase\.co/storage/v1/object/public/book-covers/';

  IF NULLIF(BTRIM(COALESCE(v_book.subtitle, '')), '') IS NULL
    AND NULLIF(BTRIM(COALESCE(p_subtitle, '')), '') IS NOT NULL THEN
    v_changed_fields := array_append(v_changed_fields, 'subtitle');
  END IF;

  IF v_current_description_is_weak
    AND NULLIF(BTRIM(COALESCE(p_description, '')), '') IS NOT NULL
    AND CHAR_LENGTH(BTRIM(p_description)) BETWEEN 10 AND 2000
    AND BTRIM(p_description) !~* '^.+ - .+\s*\([^)]+,\s*\d{4}\)$'
    AND BTRIM(p_description) !~* '^(no description|no synopsis|n/a|none|unknown)$' THEN
    v_changed_fields := array_append(v_changed_fields, 'description');
  END IF;

  IF NULLIF(BTRIM(COALESCE(v_book.publisher, '')), '') IS NULL
    AND NULLIF(BTRIM(COALESCE(p_publisher, '')), '') IS NOT NULL THEN
    v_changed_fields := array_append(v_changed_fields, 'publisher');
  END IF;

  IF v_book.publication_year IS NULL
    AND p_publication_year BETWEEN 1000 AND 2100 THEN
    v_changed_fields := array_append(v_changed_fields, 'publication_year');
  END IF;

  IF NULLIF(BTRIM(COALESCE(v_book.language, '')), '') IS NULL
    AND NULLIF(BTRIM(COALESCE(p_language, '')), '') IS NOT NULL THEN
    v_changed_fields := array_append(v_changed_fields, 'language');
  END IF;

  IF NOT v_current_cover_is_protected AND v_new_cover_is_valid THEN
    v_changed_fields := array_append(v_changed_fields, 'cover_url');
  END IF;

  UPDATE public.books
  SET
    subtitle = CASE WHEN 'subtitle' = ANY(v_changed_fields) THEN BTRIM(p_subtitle) ELSE subtitle END,
    description = CASE WHEN 'description' = ANY(v_changed_fields) THEN BTRIM(p_description) ELSE description END,
    publisher = CASE WHEN 'publisher' = ANY(v_changed_fields) THEN BTRIM(p_publisher) ELSE publisher END,
    publication_year = CASE WHEN 'publication_year' = ANY(v_changed_fields) THEN p_publication_year ELSE publication_year END,
    language = CASE WHEN 'language' = ANY(v_changed_fields) THEN LOWER(BTRIM(p_language)) ELSE language END,
    cover_url = CASE WHEN 'cover_url' = ANY(v_changed_fields) THEN p_cover_url ELSE cover_url END,
    cover_storage_path = CASE WHEN 'cover_url' = ANY(v_changed_fields) THEN p_cover_storage_path ELSE cover_storage_path END,
    cover_source = CASE WHEN 'cover_url' = ANY(v_changed_fields) THEN 'provider_mirrored' ELSE cover_source END,
    updated_at = CASE WHEN cardinality(v_changed_fields) > 0 THEN NOW() ELSE updated_at END
  WHERE id = p_expected_book_id;

  FOR v_genre IN SELECT value FROM JSONB_ARRAY_ELEMENTS(COALESCE(p_genres, '[]'::JSONB))
  LOOP
    v_genre_name := NULLIF(BTRIM(v_genre->>'name'), '');
    IF v_genre_name IS NULL OR v_genre_name <> ALL(ARRAY[
      'Literary Fiction', 'Science Fiction', 'Historical Fiction', 'Dystopian',
      'Fantasy', 'Mystery', 'Thriller', 'Horror', 'Romance', 'Adventure',
      'Memoir', 'Biography', 'Philosophy', 'Psychology', 'History', 'Science',
      'Technology', 'Business', 'Economics', 'Politics', 'Sociology',
      'Self-Development', 'Fiction'
    ]) THEN
      CONTINUE;
    END IF;

    INSERT INTO public.genres (name, normalized_name)
    VALUES (v_genre_name, public.normalize_classification_name(v_genre_name))
    ON CONFLICT (normalized_name) DO UPDATE SET name = public.genres.name
    RETURNING id INTO v_genre_id;

    v_source_provider := LEFT(COALESCE(NULLIF(BTRIM(v_genre->>'sourceProvider'), ''), 'system'), 80);
    INSERT INTO public.work_genres (work_id, genre_id, source)
    VALUES (p_expected_work_id, v_genre_id, v_source_provider)
    ON CONFLICT (work_id, genre_id) DO NOTHING;
    GET DIAGNOSTICS v_inserted = ROW_COUNT;

    IF v_inserted > 0 THEN
      v_genres_added := v_genres_added + 1;
      INSERT INTO public.metadata_enrichment_evidence (
        work_id,
        book_id,
        field_name,
        canonical_value,
        source_provider,
        provider_record_id,
        source_url,
        source_value,
        confidence,
        mapping_strategy
      ) VALUES (
        p_expected_work_id,
        NULL,
        'genre',
        v_genre_name,
        v_source_provider,
        LEFT(COALESCE(NULLIF(BTRIM(v_genre->>'providerRecordId'), ''), 'unknown'), 500),
        LEFT(NULLIF(BTRIM(v_genre->>'sourceUrl'), ''), 1000),
        LEFT(NULLIF(BTRIM(v_genre->>'sourceValue'), ''), 1000),
        CASE WHEN v_genre->>'confidence' IN ('high', 'medium', 'low') THEN v_genre->>'confidence' ELSE 'medium' END,
        LEFT(NULLIF(BTRIM(v_genre->>'mappingStrategy'), ''), 120)
      )
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  IF cardinality(v_changed_fields) > 0 THEN
    FOR v_evidence IN SELECT value FROM JSONB_ARRAY_ELEMENTS(COALESCE(p_field_evidence, '[]'::JSONB))
    LOOP
      IF v_evidence->>'fieldName' = ANY(v_changed_fields) THEN
        INSERT INTO public.metadata_enrichment_evidence (
          work_id,
          book_id,
          field_name,
          canonical_value,
          source_provider,
          provider_record_id,
          source_url,
          source_value,
          confidence,
          mapping_strategy
        ) VALUES (
          p_expected_work_id,
          p_expected_book_id,
          v_evidence->>'fieldName',
          LEFT(v_evidence->>'canonicalValue', 4000),
          LEFT(v_evidence->>'sourceProvider', 80),
          LEFT(v_evidence->>'providerRecordId', 500),
          LEFT(NULLIF(BTRIM(v_evidence->>'sourceUrl'), ''), 1000),
          LEFT(NULLIF(BTRIM(v_evidence->>'sourceValue'), ''), 1000),
          CASE WHEN v_evidence->>'confidence' IN ('high', 'medium', 'low') THEN v_evidence->>'confidence' ELSE 'medium' END,
          LEFT(NULLIF(BTRIM(v_evidence->>'mappingStrategy'), ''), 120)
        )
        ON CONFLICT DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  RETURN JSONB_BUILD_OBJECT(
    'changedFields', TO_JSONB(v_changed_fields),
    'genresAdded', v_genres_added
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_library_metadata_enrichment(
  UUID, UUID, UUID, UUID, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT, JSONB, JSONB
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_library_metadata_enrichment(
  UUID, UUID, UUID, UUID, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT, JSONB, JSONB
) TO service_role;
