BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO public, extensions;
SELECT plan(9);

INSERT INTO auth.users (id, email) VALUES
  ('81000000-0000-4000-8000-000000000001', 'public-author-user@example.test');
UPDATE public.profiles
SET is_public = TRUE, public_slug = 'public-author-user'
WHERE id = '81000000-0000-4000-8000-000000000001';

INSERT INTO public.works (id, canonical_title, normalized_canonical_title) VALUES
  ('82000000-0000-4000-8000-000000000001', 'Public Author Work', 'public author work'),
  ('82000000-0000-4000-8000-000000000002', 'Public Authorless Work', 'public authorless work');
INSERT INTO public.authors (id, name) VALUES
  ('83000000-0000-4000-8000-000000000001', 'Second Author'),
  ('83000000-0000-4000-8000-000000000002', 'First Author');
INSERT INTO public.work_authors (work_id, author_id, author_order) VALUES
  ('82000000-0000-4000-8000-000000000001', '83000000-0000-4000-8000-000000000001', 2),
  ('82000000-0000-4000-8000-000000000001', '83000000-0000-4000-8000-000000000002', 1);
INSERT INTO public.books (id, work_id, title, metadata_source) VALUES
  ('84000000-0000-4000-8000-000000000001', '82000000-0000-4000-8000-000000000001', 'Public Author Edition', 'manual'),
  ('84000000-0000-4000-8000-000000000002', '82000000-0000-4000-8000-000000000002', 'Public Authorless Edition', 'manual');
INSERT INTO public.user_library_entries (id, user_id, work_id, book_id, preferred_edition_id, is_shared, share_token) VALUES
  ('85000000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000001', '82000000-0000-4000-8000-000000000001', '84000000-0000-4000-8000-000000000001', '84000000-0000-4000-8000-000000000001', TRUE, '86000000-0000-4000-8000-000000000001'),
  ('85000000-0000-4000-8000-000000000002', '81000000-0000-4000-8000-000000000001', '82000000-0000-4000-8000-000000000002', '84000000-0000-4000-8000-000000000002', '84000000-0000-4000-8000-000000000002', TRUE, '86000000-0000-4000-8000-000000000002');

SELECT ok(has_function_privilege('anon', 'public.get_public_shared_entry(uuid)', 'EXECUTE'), 'anon can execute the fixed-shape shared-entry reader');
SELECT ok(has_function_privilege('anon', 'public.get_public_library_entries(uuid)', 'EXECUTE'), 'anon can execute the fixed-shape public-library reader');

SET LOCAL ROLE anon;
SET LOCAL request.jwt.claim.sub = '';

SELECT results_eq(
  $$SELECT array_to_string(author_names, '|') FROM public.get_public_shared_entry('86000000-0000-4000-8000-000000000001')$$,
  ARRAY['First Author|Second Author'::text],
  'shared Book exposes canonical authors in author_order'
);
SELECT results_eq(
  $$SELECT cardinality(author_names) FROM public.get_public_shared_entry('86000000-0000-4000-8000-000000000002')$$,
  ARRAY[0::integer],
  'authorless Work returns an empty author list'
);
SELECT results_eq(
  $$SELECT array_to_string(author_names, '|') FROM public.get_public_library_entries('81000000-0000-4000-8000-000000000001') ORDER BY added_at DESC LIMIT 1$$,
  ARRAY['First Author|Second Author'::text],
  'public Library exposes the same canonical author order'
);
SELECT ok(
  NOT ((SELECT to_jsonb(public_entry) FROM public.get_public_shared_entry('86000000-0000-4000-8000-000000000001') AS public_entry) ?| ARRAY['rating', 'notes', 'quotes', 'categories', 'metadata_enrichment_evidence']),
  'public Book payload keeps private library fields absent'
);
SELECT ok(
  ((SELECT to_jsonb(public_entry) FROM public.get_public_shared_entry('86000000-0000-4000-8000-000000000001') AS public_entry) ? 'author_names'),
  'public Book payload contains only the canonical author projection'
);
SELECT results_eq(
  $$SELECT title FROM public.get_public_shared_entry('86000000-0000-4000-8000-000000000001')$$,
  ARRAY['Public Author Edition'::text],
  'shared Book identity remains unchanged'
);
SELECT results_eq(
  $$SELECT count(*)::integer FROM public.work_authors WHERE work_id = '82000000-0000-4000-8000-000000000001'$$,
  ARRAY[2],
  'canonical Work author relations remain stored in work_authors'
);

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
