-- Public Library & Individual Book Sharing RLS Policies
-- Enables public reading of user_library_entries ONLY when the owner's profile is public OR for explicitly shared books (is_shared = true)

-- 1. Add share_token and is_shared to user_library_entries if not present
ALTER TABLE public.user_library_entries
  ADD COLUMN IF NOT EXISTS share_token UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS is_shared BOOLEAN NOT NULL DEFAULT false;

-- Unique constraint & index for unguessable share_token lookups
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_user_library_share_token'
  ) THEN
    ALTER TABLE public.user_library_entries
      ADD CONSTRAINT uq_user_library_share_token UNIQUE (share_token);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_user_library_share_token
  ON public.user_library_entries(share_token);

-- 2. Add public_slug to profiles if not present
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS public_slug TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_profiles_public_slug'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT uq_profiles_public_slug UNIQUE (public_slug);
  END IF;
END $$;

-- Populate public_slug for existing profiles if NULL
UPDATE public.profiles
SET public_slug = COALESCE(username, 'user_' || SUBSTRING(id::text FROM 1 FOR 8))
WHERE public_slug IS NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_public_slug
  ON public.profiles(public_slug);

-- 3. Security Definer Helper Functions to break RLS Policy Recursion
CREATE OR REPLACE FUNCTION public.is_profile_public(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT COALESCE((SELECT is_public FROM public.profiles WHERE id = p_user_id), false);
$$;

CREATE OR REPLACE FUNCTION public.user_has_shared_books(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_library_entries
    WHERE user_id = p_user_id AND is_shared = true
  );
$$;

-- 4. Row Level Security Policies for user_library_entries
ALTER TABLE public.user_library_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_library_select_own" ON public.user_library_entries;
DROP POLICY IF EXISTS "user_library_select_public" ON public.user_library_entries;
DROP POLICY IF EXISTS "user_library_select_policy" ON public.user_library_entries;

CREATE POLICY "user_library_select_policy"
  ON public.user_library_entries FOR SELECT
  USING (
    -- Owner can select their own entries
    auth.uid() = user_id
    -- OR if owner's profile is public
    OR public.is_profile_public(user_id) = true
    -- OR if the individual book entry is explicitly shared
    OR (is_shared = true AND share_token IS NOT NULL)
  );

-- 5. Row Level Security Policies for profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_policy" ON public.profiles;

CREATE POLICY "profiles_select_policy"
  ON public.profiles FOR SELECT
  USING (
    auth.uid() = id
    OR is_public = true
    OR public.user_has_shared_books(id) = true
  );

-- 6. Row Level Security Policies for Catalog Metadata (books, authors, book_authors)
-- Allows public reading of general catalog metadata so public libraries and shared books render metadata properly
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "books_select_authenticated" ON public.books;
DROP POLICY IF EXISTS "books_select_public" ON public.books;
CREATE POLICY "books_select_public" ON public.books FOR SELECT USING (true);

ALTER TABLE public.authors ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authors_select_authenticated" ON public.authors;
DROP POLICY IF EXISTS "authors_select_public" ON public.authors;
CREATE POLICY "authors_select_public" ON public.authors FOR SELECT USING (true);

ALTER TABLE public.book_authors ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "book_authors_select_authenticated" ON public.book_authors;
DROP POLICY IF EXISTS "book_authors_select_public" ON public.book_authors;
CREATE POLICY "book_authors_select_public" ON public.book_authors FOR SELECT USING (true);
