-- NU Digital Library — Phase 3 Core Library Schema Migration
-- Creates: books, authors, book_authors, user_library_entries tables
-- Creates: book_status enum, read_at trigger, add_manual_book_to_library RPC
-- Creates: book-covers storage bucket with RLS
-- Implements: strict RLS denying direct authenticated INSERT on global tables

-- ============================================================
-- 1. ENUM TYPE
-- ============================================================
CREATE TYPE public.book_status AS ENUM ('read', 'reading', 'want_to_read');

-- ============================================================
-- 2. AUTHORS TABLE
-- ============================================================
CREATE TABLE public.authors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_authors_name_not_empty CHECK (TRIM(name) <> '')
);

CREATE INDEX idx_authors_name ON public.authors (name);

DROP TRIGGER IF EXISTS set_authors_updated_at ON public.authors;
CREATE TRIGGER set_authors_updated_at
  BEFORE UPDATE ON public.authors
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Trim name on insert/update
CREATE OR REPLACE FUNCTION public.handle_author_trim()
RETURNS TRIGGER AS $$
BEGIN
  NEW.name = TRIM(NEW.name);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER authors_trim_name
  BEFORE INSERT OR UPDATE ON public.authors
  FOR EACH ROW EXECUTE FUNCTION public.handle_author_trim();

-- ============================================================
-- 3. BOOKS TABLE
-- ============================================================
CREATE TABLE public.books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  subtitle TEXT,
  description TEXT,
  cover_url TEXT,
  publication_year INTEGER,
  language TEXT,
  publisher TEXT,
  primary_isbn TEXT,
  metadata_source TEXT NOT NULL DEFAULT 'manual',
  external_source_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_books_title_not_empty CHECK (TRIM(title) <> ''),
  CONSTRAINT chk_books_publication_year CHECK (
    publication_year IS NULL OR (publication_year >= 1000 AND publication_year <= 2100)
  )
);

CREATE INDEX idx_books_title ON public.books (title);
CREATE UNIQUE INDEX idx_books_primary_isbn ON public.books (primary_isbn) WHERE primary_isbn IS NOT NULL;
CREATE UNIQUE INDEX idx_books_source_external ON public.books (metadata_source, external_source_id) WHERE external_source_id IS NOT NULL;

DROP TRIGGER IF EXISTS set_books_updated_at ON public.books;
CREATE TRIGGER set_books_updated_at
  BEFORE UPDATE ON public.books
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Trim title and normalize ISBN on insert/update
CREATE OR REPLACE FUNCTION public.handle_book_normalize()
RETURNS TRIGGER AS $$
BEGIN
  NEW.title = TRIM(NEW.title);
  IF NEW.primary_isbn IS NOT NULL THEN
    NEW.primary_isbn = REPLACE(REPLACE(TRIM(NEW.primary_isbn), '-', ''), ' ', '');
    IF NEW.primary_isbn = '' THEN
      NEW.primary_isbn = NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER books_normalize
  BEFORE INSERT OR UPDATE ON public.books
  FOR EACH ROW EXECUTE FUNCTION public.handle_book_normalize();

-- ============================================================
-- 4. BOOK_AUTHORS JUNCTION TABLE
-- ============================================================
CREATE TABLE public.book_authors (
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.authors(id) ON DELETE CASCADE,
  author_order INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (book_id, author_id),
  CONSTRAINT uq_book_authors_order UNIQUE (book_id, author_order)
);

-- ============================================================
-- 5. USER_LIBRARY_ENTRIES TABLE
-- ============================================================
CREATE TABLE public.user_library_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  book_id UUID NOT NULL REFERENCES public.books(id) ON DELETE RESTRICT,
  status public.book_status NOT NULL DEFAULT 'want_to_read',
  read_at DATE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_user_library_user_book UNIQUE (user_id, book_id)
);

CREATE INDEX idx_user_library_user_status ON public.user_library_entries (user_id, status);
CREATE INDEX idx_user_library_user_added ON public.user_library_entries (user_id, added_at DESC);

DROP TRIGGER IF EXISTS set_user_library_entries_updated_at ON public.user_library_entries;
CREATE TRIGGER set_user_library_entries_updated_at
  BEFORE UPDATE ON public.user_library_entries
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ============================================================
-- 6. READ_AT AUTOMATIC TRIGGER
-- On INSERT or UPDATE: if status = 'read' AND read_at IS NULL → set CURRENT_DATE
-- Never clears read_at when changing away from 'read'
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_library_entry_read_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'read' AND NEW.read_at IS NULL THEN
    NEW.read_at = CURRENT_DATE;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER library_entry_read_at
  BEFORE INSERT OR UPDATE ON public.user_library_entries
  FOR EACH ROW EXECUTE FUNCTION public.handle_library_entry_read_at();

-- ============================================================
-- 7. ROW LEVEL SECURITY
-- ============================================================

-- 7a. BOOKS — authenticated can SELECT only, no direct INSERT/UPDATE/DELETE
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;

CREATE POLICY "books_select_authenticated"
  ON public.books FOR SELECT
  TO authenticated
  USING (true);

-- 7b. AUTHORS — authenticated can SELECT only
ALTER TABLE public.authors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authors_select_authenticated"
  ON public.authors FOR SELECT
  TO authenticated
  USING (true);

-- 7c. BOOK_AUTHORS — authenticated can SELECT only
ALTER TABLE public.book_authors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "book_authors_select_authenticated"
  ON public.book_authors FOR SELECT
  TO authenticated
  USING (true);

-- 7d. USER_LIBRARY_ENTRIES — owner-only ALL operations
ALTER TABLE public.user_library_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_library_select_own"
  ON public.user_library_entries FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "user_library_insert_own"
  ON public.user_library_entries FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_library_update_own"
  ON public.user_library_entries FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_library_delete_own"
  ON public.user_library_entries FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================
-- 8. ATOMIC RPC: add_manual_book_to_library
-- SECURITY DEFINER to bypass RLS on books/authors/book_authors
-- but derives user_id exclusively from auth.uid()
-- ============================================================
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
SET search_path = public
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

  -- 5. Get or create author (conflict-safe)
  INSERT INTO public.authors (name)
  VALUES (v_trimmed_author)
  ON CONFLICT DO NOTHING;

  SELECT id INTO v_author_id
  FROM public.authors
  WHERE LOWER(TRIM(name)) = LOWER(v_trimmed_author)
  LIMIT 1;

  IF v_author_id IS NULL THEN
    -- Race condition fallback: insert again
    INSERT INTO public.authors (name)
    VALUES (v_trimmed_author)
    RETURNING id INTO v_author_id;
  END IF;

  -- 6. Create book record (manual source, no ISBN dedup for manual entries)
  INSERT INTO public.books (title, publication_year, cover_url, metadata_source)
  VALUES (v_trimmed_title, p_publication_year, p_cover_url, 'manual')
  RETURNING id INTO v_book_id;

  -- 7. Create book_authors relationship
  INSERT INTO public.book_authors (book_id, author_id, author_order)
  VALUES (v_book_id, v_author_id, 1);

  -- 8. Create user_library_entries row (read_at trigger handles defaulting)
  INSERT INTO public.user_library_entries (user_id, book_id, status, read_at)
  VALUES (v_user_id, v_book_id, p_status, p_read_at)
  RETURNING id INTO v_entry_id;

  RETURN v_entry_id;
END;
$$;

-- Grant EXECUTE to authenticated users only
REVOKE ALL ON FUNCTION public.add_manual_book_to_library FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_manual_book_to_library TO authenticated;

-- ============================================================
-- 9. BOOK-COVERS STORAGE BUCKET
-- ============================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'book-covers',
  'book-covers',
  true,
  5242880, -- 5MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS for book-covers bucket
DROP POLICY IF EXISTS "book_covers_public_select" ON storage.objects;
CREATE POLICY "book_covers_public_select"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'book-covers');

DROP POLICY IF EXISTS "book_covers_authenticated_insert" ON storage.objects;
CREATE POLICY "book_covers_authenticated_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'book-covers' AND
    (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "book_covers_authenticated_update" ON storage.objects;
CREATE POLICY "book_covers_authenticated_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'book-covers' AND
    (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'book-covers' AND
    (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "book_covers_authenticated_delete" ON storage.objects;
CREATE POLICY "book_covers_authenticated_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'book-covers' AND
    (storage.foldername(name))[1] = auth.uid()::text
  );
