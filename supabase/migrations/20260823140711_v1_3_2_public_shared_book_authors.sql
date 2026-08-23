-- V1.3.2: expose canonical Work authors to public Book/Library readers without
-- opening the work_authors table to anon or widening any private payload.
-- The existing public functions are recreated because PostgreSQL cannot change
-- a RETURNS TABLE shape with CREATE OR REPLACE FUNCTION.

DROP FUNCTION IF EXISTS public.get_public_library_entries(UUID);
DROP FUNCTION IF EXISTS public.get_public_shared_entry(UUID);

CREATE FUNCTION public.get_public_library_entries(p_user_id UUID)
RETURNS TABLE (
  id UUID,
  user_id UUID,
  work_id UUID,
  status public.book_status,
  started_at DATE,
  read_at DATE,
  added_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  share_token UUID,
  is_shared BOOLEAN,
  book_id UUID,
  title TEXT,
  subtitle TEXT,
  description TEXT,
  cover_url TEXT,
  publication_year INTEGER,
  language TEXT,
  publisher TEXT,
  primary_isbn TEXT,
  author_names TEXT[]
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
  SELECT
    entry.id,
    entry.user_id,
    entry.work_id,
    entry.status,
    entry.started_at,
    entry.read_at,
    entry.added_at,
    entry.updated_at,
    entry.share_token,
    entry.is_shared,
    edition.id,
    edition.title,
    edition.subtitle,
    edition.description,
    edition.cover_url,
    edition.publication_year,
    edition.language,
    edition.publisher,
    edition.primary_isbn,
    COALESCE((
      SELECT ARRAY_AGG(author.name ORDER BY work_author.author_order, author.name)
      FROM public.work_authors AS work_author
      JOIN public.authors AS author ON author.id = work_author.author_id
      WHERE work_author.work_id = entry.work_id
    ), ARRAY[]::TEXT[])
  FROM public.user_library_entries AS entry
  JOIN public.books AS edition
    ON edition.id = COALESCE(entry.preferred_edition_id, entry.book_id)
  WHERE entry.user_id = p_user_id
    AND (
      (SELECT auth.uid()) = entry.user_id
      OR public.is_profile_public(entry.user_id) = TRUE
    )
  ORDER BY entry.added_at DESC;
$$;

CREATE FUNCTION public.get_public_shared_entry(p_token UUID)
RETURNS TABLE (
  id UUID,
  user_id UUID,
  work_id UUID,
  status public.book_status,
  started_at DATE,
  read_at DATE,
  added_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  share_token UUID,
  is_shared BOOLEAN,
  book_id UUID,
  title TEXT,
  subtitle TEXT,
  description TEXT,
  cover_url TEXT,
  publication_year INTEGER,
  language TEXT,
  publisher TEXT,
  primary_isbn TEXT,
  author_names TEXT[]
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
  SELECT
    entry.id,
    entry.user_id,
    entry.work_id,
    entry.status,
    entry.started_at,
    entry.read_at,
    entry.added_at,
    entry.updated_at,
    entry.share_token,
    entry.is_shared,
    edition.id,
    edition.title,
    edition.subtitle,
    edition.description,
    edition.cover_url,
    edition.publication_year,
    edition.language,
    edition.publisher,
    edition.primary_isbn,
    COALESCE((
      SELECT ARRAY_AGG(author.name ORDER BY work_author.author_order, author.name)
      FROM public.work_authors AS work_author
      JOIN public.authors AS author ON author.id = work_author.author_id
      WHERE work_author.work_id = entry.work_id
    ), ARRAY[]::TEXT[])
  FROM public.user_library_entries AS entry
  JOIN public.books AS edition
    ON edition.id = COALESCE(entry.preferred_edition_id, entry.book_id)
  WHERE (entry.share_token = p_token OR entry.id = p_token)
    AND (
      (SELECT auth.uid()) = entry.user_id
      OR entry.is_shared = TRUE
      OR public.is_profile_public(entry.user_id) = TRUE
    )
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_public_library_entries(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_shared_entry(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_library_entries(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_shared_entry(UUID) TO anon, authenticated;
