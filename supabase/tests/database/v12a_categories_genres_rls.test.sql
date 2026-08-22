BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(13);

INSERT INTO auth.users (id, email) VALUES
  ('10000000-0000-4000-8000-000000000001', 'category-user-1@example.test'),
  ('10000000-0000-4000-8000-000000000002', 'category-user-2@example.test');

INSERT INTO public.works (id, canonical_title, normalized_canonical_title) VALUES
  ('20000000-0000-4000-8000-000000000001', 'Category Test Work', 'category test work');

INSERT INTO public.books (id, work_id, title, metadata_source) VALUES
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Category Test Edition', 'manual');

INSERT INTO public.user_library_entries (id, user_id, work_id, book_id, preferred_edition_id) VALUES
  ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001');

INSERT INTO public.genres (id, name, normalized_name) VALUES
  ('50000000-0000-4000-8000-000000000001', 'Science Fiction', 'ignored');
INSERT INTO public.work_genres (work_id, genre_id, source) VALUES
  ('20000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'system');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';

SELECT lives_ok(
  $$INSERT INTO public.library_categories (id, user_id, name, normalized_name) VALUES ('60000000-0000-4000-8000-000000000001', auth.uid(), '  To   Research  ', 'ignored')$$,
  'owner creates a category'
);

SELECT results_eq(
  $$SELECT name || '|' || normalized_name FROM public.library_categories WHERE id = '60000000-0000-4000-8000-000000000001'$$,
  ARRAY['To Research|to research'::text],
  'category display and normalized names are deterministic'
);

SELECT throws_ok(
  $$INSERT INTO public.library_categories (user_id, name, normalized_name) VALUES (auth.uid(), 'TO RESEARCH', 'ignored')$$,
  '23505',
  'duplicate key value violates unique constraint "uq_library_categories_user_normalized"',
  'normalized duplicate is rejected for one user'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';

SELECT lives_ok(
  $$INSERT INTO public.library_categories (id, user_id, name, normalized_name) VALUES ('60000000-0000-4000-8000-000000000002', auth.uid(), 'To Research', 'ignored')$$,
  'another user may independently use the same category name'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';

SELECT results_eq(
  'SELECT count(*) FROM public.library_categories',
  ARRAY[1::bigint],
  'owner cannot read another users category'
);

SELECT lives_ok(
  $$INSERT INTO public.user_library_entry_categories (entry_id, category_id) VALUES ('40000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001')$$,
  'owner assigns own category to own entry'
);

SELECT throws_ok(
  $$INSERT INTO public.user_library_entry_categories (entry_id, category_id) VALUES ('40000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002')$$,
  '42501',
  'new row violates row-level security policy for table "user_library_entry_categories"',
  'owner cannot assign another users category'
);

SELECT throws_ok(
  $$INSERT INTO public.user_library_entry_categories (entry_id, category_id) VALUES ('40000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000001')$$,
  '42501',
  'new row violates row-level security policy for table "user_library_entry_categories"',
  'owner cannot assign a category to another users entry'
);

SELECT is_empty(
  $$UPDATE public.library_categories SET name = 'Hacked' WHERE id = '60000000-0000-4000-8000-000000000002' RETURNING id$$,
  'owner cannot mutate another users category'
);

SELECT lives_ok(
  $$DELETE FROM public.library_categories WHERE id = '60000000-0000-4000-8000-000000000001'$$,
  'owner deletes own category'
);

SELECT results_eq(
  $$SELECT count(*) FROM public.user_library_entries WHERE id = '40000000-0000-4000-8000-000000000001'$$,
  ARRAY[1::bigint],
  'deleting a category preserves the library entry'
);

RESET ROLE;
SET LOCAL ROLE anon;
SET LOCAL request.jwt.claim.sub = '';

SELECT throws_ok(
  $$SELECT * FROM public.library_categories$$,
  '42501',
  'permission denied for table library_categories',
  'anonymous readers cannot access private categories'
);

SELECT results_eq(
  $$SELECT name FROM public.genres WHERE id = '50000000-0000-4000-8000-000000000001'$$,
  ARRAY['Science Fiction'::text],
  'anonymous readers may read canonical genre metadata'
);

SELECT * FROM finish();
ROLLBACK;
