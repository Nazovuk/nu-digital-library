BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(49);

INSERT INTO auth.users (id, email) VALUES
  ('13000000-0000-4000-8000-000000000001', 'import-owner-1@example.test'),
  ('13000000-0000-4000-8000-000000000002', 'import-owner-2@example.test');

INSERT INTO public.authors (id, name) VALUES
  ('23000000-0000-4000-8000-000000000001', 'Exact Author'),
  ('23000000-0000-4000-8000-000000000002', 'No ISBN Author'),
  ('23000000-0000-4000-8000-000000000003', 'Ambiguous Author');

INSERT INTO public.works (id, canonical_title, normalized_canonical_title) VALUES
  ('33000000-0000-4000-8000-000000000001', 'Existing ISBN Book', public.normalize_title_text('Existing ISBN Book')),
  ('33000000-0000-4000-8000-000000000002', 'No ISBN Exact Book', public.normalize_title_text('No ISBN Exact Book')),
  ('33000000-0000-4000-8000-000000000003', 'Ambiguous Book', public.normalize_title_text('Ambiguous Book')),
  ('33000000-0000-4000-8000-000000000004', 'Ambiguous Book', public.normalize_title_text('Ambiguous Book'));

INSERT INTO public.work_authors (work_id, author_id, author_order) VALUES
  ('33000000-0000-4000-8000-000000000001', '23000000-0000-4000-8000-000000000001', 1),
  ('33000000-0000-4000-8000-000000000002', '23000000-0000-4000-8000-000000000002', 1),
  ('33000000-0000-4000-8000-000000000003', '23000000-0000-4000-8000-000000000003', 1),
  ('33000000-0000-4000-8000-000000000004', '23000000-0000-4000-8000-000000000003', 1);

INSERT INTO public.books (id, work_id, title, primary_isbn, publisher, publication_year, language, metadata_source) VALUES
  ('43000000-0000-4000-8000-000000000001', '33000000-0000-4000-8000-000000000001', 'Existing ISBN Book', '9786055029272', 'Canonical Publisher', 2014, 'tr', 'qualified'),
  ('43000000-0000-4000-8000-000000000002', '33000000-0000-4000-8000-000000000002', 'No ISBN Exact Book', NULL, 'Exact Publisher', 2020, 'en', 'qualified'),
  ('43000000-0000-4000-8000-000000000003', '33000000-0000-4000-8000-000000000003', 'Ambiguous Book A', NULL, NULL, NULL, 'en', 'qualified'),
  ('43000000-0000-4000-8000-000000000004', '33000000-0000-4000-8000-000000000004', 'Ambiguous Book B', NULL, NULL, NULL, 'en', 'qualified');

INSERT INTO public.edition_identifiers (edition_id, identifier_type, identifier_value, source) VALUES
  ('43000000-0000-4000-8000-000000000001', 'isbn_13', '9786055029272', 'qualified');

INSERT INTO public.user_library_entries (
  id, user_id, work_id, book_id, preferred_edition_id, status, added_at, started_at, read_at, rating, is_shared, share_token
) VALUES
  ('53000000-0000-4000-8000-000000000001', '13000000-0000-4000-8000-000000000001', '33000000-0000-4000-8000-000000000001', '43000000-0000-4000-8000-000000000001', '43000000-0000-4000-8000-000000000001', 'read', '2026-01-01T00:00:00Z', '2026-01-02', '2026-01-20', 5, true, '73000000-0000-4000-8000-000000000001'),
  ('53000000-0000-4000-8000-000000000002', '13000000-0000-4000-8000-000000000002', '33000000-0000-4000-8000-000000000001', '43000000-0000-4000-8000-000000000001', '43000000-0000-4000-8000-000000000001', 'reading', '2026-02-01T00:00:00Z', NULL, NULL, NULL, false, '73000000-0000-4000-8000-000000000002');

INSERT INTO public.library_categories (id, user_id, name, normalized_name) VALUES
  ('63000000-0000-4000-8000-000000000001', '13000000-0000-4000-8000-000000000001', 'Existing Category', 'ignored');
INSERT INTO public.user_library_entry_categories (entry_id, category_id) VALUES
  ('53000000-0000-4000-8000-000000000001', '63000000-0000-4000-8000-000000000001');

INSERT INTO public.library_notes (id, user_id, entry_id, body, created_at, updated_at) VALUES
  ('83000000-0000-4000-8000-000000000001', '13000000-0000-4000-8000-000000000001', '53000000-0000-4000-8000-000000000001', 'Existing note', '2026-01-05T10:00:00Z', '2026-01-05T10:00:00Z');
INSERT INTO public.library_quotes (id, user_id, entry_id, quote_text, location, created_at, updated_at) VALUES
  ('83000000-0000-4000-8000-000000000002', '13000000-0000-4000-8000-000000000001', '53000000-0000-4000-8000-000000000001', 'Existing quote', 'p. 1', '2026-01-06T10:00:00Z', '2026-01-06T10:00:00Z');

INSERT INTO public.genres (id, name, normalized_name) VALUES
  ('93000000-0000-4000-8000-000000000001', 'Canonical Genre', 'ignored');
INSERT INTO public.work_genres (work_id, genre_id, source) VALUES
  ('33000000-0000-4000-8000-000000000001', '93000000-0000-4000-8000-000000000001', 'system');

CREATE TEMP TABLE v12g_payload (payload JSONB);
GRANT SELECT ON v12g_payload TO authenticated;
INSERT INTO v12g_payload VALUES (jsonb_build_array(
  jsonb_build_object(
    'sourceIndex', 0, 'title', 'Existing ISBN Book', 'subtitle', 'Uploaded subtitle', 'authors', jsonb_build_array('Exact Author'),
    'edition', jsonb_build_object('isbn13', '9786055029272', 'isbn10', NULL, 'publisher', 'Uploaded Publisher', 'publicationYear', 2025, 'language', 'en', 'description', 'Uploaded description', 'coverUrl', NULL),
    'status', 'want_to_read', 'addedAt', '2026-08-01T00:00:00Z', 'startedAt', '2026-08-02', 'readAt', '2026-08-20', 'rating', 3,
    'categories', jsonb_build_array('Existing Category', ' Favorites '), 'genres', jsonb_build_array('Uploaded Arbitrary Genre'), 'importedSharedState', true,
    'notes', jsonb_build_array(
      jsonb_build_object('body', ' Existing   note ', 'createdAt', '2026-01-05T10:00:00Z', 'updatedAt', '2026-01-05T10:00:00Z'),
      jsonb_build_object('body', 'Restored note', 'createdAt', '2026-08-03T10:00:00Z', 'updatedAt', '2026-08-03T11:00:00Z')
    ),
    'quotes', jsonb_build_array(
      jsonb_build_object('text', ' Existing   quote ', 'location', ' p. 1 ', 'createdAt', '2026-01-06T10:00:00Z', 'updatedAt', '2026-01-06T10:00:00Z'),
      jsonb_build_object('text', 'Restored quote', 'location', NULL, 'createdAt', '2026-08-04T10:00:00Z', 'updatedAt', '2026-08-04T10:00:00Z')
    )
  ),
  jsonb_build_object(
    'sourceIndex', 1, 'title', 'New ISBN Book', 'subtitle', NULL, 'authors', jsonb_build_array('New Author'),
    'edition', jsonb_build_object('isbn13', '9780306406157', 'isbn10', '0306406152', 'publisher', 'New Publisher', 'publicationYear', 2024, 'language', 'en', 'description', NULL, 'coverUrl', NULL),
    'status', 'reading', 'addedAt', '2025-12-01T00:00:00Z', 'startedAt', '2025-12-02', 'readAt', NULL, 'rating', 4,
    'categories', jsonb_build_array('Favorites'), 'genres', jsonb_build_array('Never Create This Genre'), 'importedSharedState', true,
    'notes', '[]'::jsonb, 'quotes', '[]'::jsonb
  ),
  jsonb_build_object(
    'sourceIndex', 2, 'title', 'No ISBN Exact Book', 'subtitle', NULL, 'authors', jsonb_build_array('No ISBN Author'),
    'edition', jsonb_build_object('isbn13', NULL, 'isbn10', NULL, 'publisher', 'Exact Publisher', 'publicationYear', 2020, 'language', 'en', 'description', NULL, 'coverUrl', NULL),
    'status', 'want_to_read', 'addedAt', '2026-03-01T00:00:00Z', 'startedAt', NULL, 'readAt', NULL, 'rating', NULL,
    'categories', '[]'::jsonb, 'genres', '[]'::jsonb, 'importedSharedState', false, 'notes', '[]'::jsonb, 'quotes', '[]'::jsonb
  ),
  jsonb_build_object(
    'sourceIndex', 3, 'title', 'Ambiguous Book', 'subtitle', NULL, 'authors', jsonb_build_array('Ambiguous Author'),
    'edition', jsonb_build_object('isbn13', NULL, 'isbn10', NULL, 'publisher', NULL, 'publicationYear', NULL, 'language', 'en', 'description', NULL, 'coverUrl', NULL),
    'status', 'want_to_read', 'addedAt', '2026-04-01T00:00:00Z', 'startedAt', NULL, 'readAt', NULL, 'rating', NULL,
    'categories', '[]'::jsonb, 'genres', '[]'::jsonb, 'importedSharedState', false, 'notes', '[]'::jsonb, 'quotes', '[]'::jsonb
  )
));

SELECT has_function('public', 'preview_library_backup', ARRAY['jsonb'], 'preview RPC exists');
SELECT has_function('public', 'import_library_backup', ARRAY['jsonb'], 'import RPC exists');
SELECT ok(NOT has_function_privilege('anon', 'public.preview_library_backup(jsonb)', 'EXECUTE'), 'anon cannot preview imports');
SELECT ok(NOT has_function_privilege('anon', 'public.import_library_backup(jsonb)', 'EXECUTE'), 'anon cannot import backups');
SELECT ok(has_function_privilege('authenticated', 'public.preview_library_backup(jsonb)', 'EXECUTE'), 'authenticated owner can preview');
SELECT ok(has_function_privilege('authenticated', 'public.import_library_backup(jsonb)', 'EXECUTE'), 'authenticated owner can import');
SELECT ok(NOT has_schema_privilege('anon', 'private', 'USAGE'), 'private implementation schema is not available to anon');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '';
SELECT throws_ok($$SELECT public.preview_library_backup('[]'::jsonb)$$, '42501', NULL, 'preview requires authenticated identity');
SELECT throws_ok($$SELECT public.import_library_backup('[]'::jsonb)$$, '42501', NULL, 'import requires authenticated identity');

SET LOCAL request.jwt.claim.sub = '13000000-0000-4000-8000-000000000001';
SELECT results_eq(
  $$SELECT jsonb_path_query_array(public.preview_library_backup(payload), '$[*].status')::text FROM v12g_payload$$,
  ARRAY['["merge", "new", "new", "review_required"]'::text],
  'preview classifies merge, new, no-ISBN match and ambiguous review without mutation'
);
SELECT results_eq($$SELECT count(*)::integer FROM public.user_library_entries WHERE user_id = '13000000-0000-4000-8000-000000000001'$$, ARRAY[1], 'preview is read-only');

SELECT lives_ok($$SELECT public.import_library_backup(payload) FROM v12g_payload$$, 'safe import executes atomically');

RESET ROLE;
SELECT results_eq($$SELECT count(*)::integer FROM public.works WHERE id = '33000000-0000-4000-8000-000000000001'$$, ARRAY[1], 'exact ISBN reuses canonical Work');
SELECT results_eq($$SELECT count(*)::integer FROM public.books WHERE primary_isbn = '9786055029272'$$, ARRAY[1], 'exact ISBN creates no duplicate edition');
SELECT results_eq($$SELECT count(*)::integer FROM public.user_library_entries WHERE user_id = '13000000-0000-4000-8000-000000000001' AND work_id = '33000000-0000-4000-8000-000000000001'$$, ARRAY[1], 'existing personal entry is not duplicated');
SELECT results_eq($$SELECT status::text FROM public.user_library_entries WHERE id = '53000000-0000-4000-8000-000000000001'$$, ARRAY['read'::text], 'existing meaningful status wins');
SELECT results_eq($$SELECT started_at::text FROM public.user_library_entries WHERE id = '53000000-0000-4000-8000-000000000001'$$, ARRAY['2026-01-02'::text], 'existing started_at is preserved');
SELECT results_eq($$SELECT read_at::text FROM public.user_library_entries WHERE id = '53000000-0000-4000-8000-000000000001'$$, ARRAY['2026-01-20'::text], 'existing read_at is preserved');
SELECT results_eq($$SELECT rating::integer FROM public.user_library_entries WHERE id = '53000000-0000-4000-8000-000000000001'$$, ARRAY[5], 'existing rating is preserved');
SELECT results_eq($$SELECT added_at::text FROM public.user_library_entries WHERE id = '53000000-0000-4000-8000-000000000001'$$, ARRAY['2026-01-01 00:00:00+00'::text], 'existing added_at is preserved');
SELECT results_eq($$SELECT is_shared::text || '|' || share_token::text FROM public.user_library_entries WHERE id = '53000000-0000-4000-8000-000000000001'$$, ARRAY['true|73000000-0000-4000-8000-000000000001'::text], 'existing sharing state and token are preserved');
SELECT results_eq($$SELECT publisher || '|' || publication_year::text || '|' || language FROM public.books WHERE id = '43000000-0000-4000-8000-000000000001'$$, ARRAY['Canonical Publisher|2014|tr'::text], 'uploaded metadata does not overwrite an existing canonical edition');

SELECT results_eq($$SELECT count(*)::integer FROM public.library_categories WHERE user_id = '13000000-0000-4000-8000-000000000001' AND normalized_name = 'existing category'$$, ARRAY[1], 'existing normalized Category is reused');
SELECT results_eq($$SELECT count(*)::integer FROM public.library_categories WHERE user_id = '13000000-0000-4000-8000-000000000001' AND normalized_name = 'favorites'$$, ARRAY[1], 'missing Category is created by normalized name');
SELECT results_eq($$SELECT count(*)::integer FROM public.user_library_entry_categories WHERE entry_id = '53000000-0000-4000-8000-000000000001'$$, ARRAY[2], 'Category assignments merge idempotently');
SELECT results_eq($$SELECT count(*)::integer FROM public.library_notes WHERE entry_id = '53000000-0000-4000-8000-000000000001'$$, ARRAY[2], 'new Note is restored while identical Note is deduplicated');
SELECT results_eq($$SELECT updated_at::text FROM public.library_notes WHERE body = 'Restored note'$$, ARRAY['2026-08-03 11:00:00+00'::text], 'portable Note timestamps are preserved');
SELECT results_eq($$SELECT count(*)::integer FROM public.library_quotes WHERE entry_id = '53000000-0000-4000-8000-000000000001'$$, ARRAY[2], 'new Quote is restored while identical Quote is deduplicated');
SELECT results_eq($$SELECT COALESCE(location, 'null') FROM public.library_quotes WHERE quote_text = 'Restored quote'$$, ARRAY['null'::text], 'nullable Quote location is restored');

SELECT results_eq($$SELECT count(*)::integer FROM public.genres$$, ARRAY[1], 'uploaded arbitrary Genre cannot create global Genre vocabulary');
SELECT results_eq($$SELECT count(*)::integer FROM public.work_genres$$, ARRAY[1], 'import does not mutate canonical Work Genre assignments');
SELECT results_eq($$SELECT count(*)::integer FROM public.books WHERE primary_isbn = '9780306406157'$$, ARRAY[1], 'new valid ISBN creates one canonical edition through approved add path');
SELECT results_eq($$SELECT count(*)::integer FROM public.user_library_entries AS entry JOIN public.books AS book ON book.id = entry.preferred_edition_id WHERE entry.user_id = '13000000-0000-4000-8000-000000000001' AND book.primary_isbn = '9780306406157'$$, ARRAY[1], 'new ISBN creates one owner-scoped Library Entry');
SELECT results_eq($$SELECT status::text || '|' || started_at::text || '|' || rating::text FROM public.user_library_entries AS entry JOIN public.books AS book ON book.id = entry.preferred_edition_id WHERE entry.user_id = '13000000-0000-4000-8000-000000000001' AND book.primary_isbn = '9780306406157'$$, ARRAY['reading|2025-12-02|4'::text], 'new entry restores status, started_at and missing rating');
SELECT results_eq($$SELECT is_shared::text FROM public.user_library_entries AS entry JOIN public.books AS book ON book.id = entry.preferred_edition_id WHERE entry.user_id = '13000000-0000-4000-8000-000000000001' AND book.primary_isbn = '9780306406157'$$, ARRAY['false'::text], 'imported shared=true never auto-shares a new entry');
SELECT results_eq($$SELECT added_at::text FROM public.user_library_entries AS entry JOIN public.books AS book ON book.id = entry.preferred_edition_id WHERE entry.user_id = '13000000-0000-4000-8000-000000000001' AND book.primary_isbn = '9780306406157'$$, ARRAY['2025-12-01 00:00:00+00'::text], 'safe exported added_at is restored for a new entry');
SELECT results_eq($$SELECT count(*)::integer FROM public.user_library_entries WHERE user_id = '13000000-0000-4000-8000-000000000001' AND work_id = '33000000-0000-4000-8000-000000000002'$$, ARRAY[1], 'no-ISBN exact title-author identity reuses existing Work');
SELECT results_eq($$SELECT count(*)::integer FROM public.works WHERE normalized_canonical_title = public.normalize_title_text('No ISBN Exact Book')$$, ARRAY[1], 'no-ISBN exact match creates no duplicate Work');
SELECT results_eq($$SELECT count(*)::integer FROM public.user_library_entries WHERE user_id = '13000000-0000-4000-8000-000000000001' AND work_id IN ('33000000-0000-4000-8000-000000000003','33000000-0000-4000-8000-000000000004')$$, ARRAY[0], 'ambiguous no-ISBN item is review-required and skipped');
SELECT results_eq($$SELECT status::text || '|' || COALESCE(rating::text, 'null') FROM public.user_library_entries WHERE id = '53000000-0000-4000-8000-000000000002'$$, ARRAY['reading|null'::text], 'another owners entry is untouched');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '13000000-0000-4000-8000-000000000001';
SELECT results_eq(
  $$SELECT jsonb_path_query_array(public.import_library_backup(payload)->'items', '$[*].status')::text FROM v12g_payload$$,
  ARRAY['["already_present", "already_present", "already_present", "review_required"]'::text],
  'repeating the exact import is idempotent and reports truthful outcomes'
);
RESET ROLE;
SELECT results_eq($$SELECT count(*)::integer FROM public.user_library_entries WHERE user_id = '13000000-0000-4000-8000-000000000001'$$, ARRAY[3], 'repeat import creates no duplicate personal entries');
SELECT results_eq($$SELECT count(*)::integer FROM public.library_categories WHERE user_id = '13000000-0000-4000-8000-000000000001'$$, ARRAY[2], 'repeat import creates no duplicate Categories');
SELECT results_eq($$SELECT count(*)::integer FROM public.library_notes WHERE user_id = '13000000-0000-4000-8000-000000000001'$$, ARRAY[2], 'repeat import creates no duplicate Notes');
SELECT results_eq($$SELECT count(*)::integer FROM public.library_quotes WHERE user_id = '13000000-0000-4000-8000-000000000001'$$, ARRAY[2], 'repeat import creates no duplicate Quotes');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '13000000-0000-4000-8000-000000000001';
SELECT throws_ok(
  $$SELECT public.preview_library_backup(jsonb_build_array((payload->0) || jsonb_build_object('userId', '13000000-0000-4000-8000-000000000002'))) FROM v12g_payload$$,
  '22023', NULL, 'uploaded owner/internal identity fields are rejected rather than accepted'
);
SELECT throws_ok(
  $$SELECT public.preview_library_backup(jsonb_build_array((payload->0) || jsonb_build_object('shareToken', 'secret-token'))) FROM v12g_payload$$,
  '22023', NULL, 'uploaded share tokens are rejected'
);

CREATE TEMP TABLE v12g_atomic_before AS SELECT count(*)::integer AS entry_count FROM public.user_library_entries WHERE user_id = '13000000-0000-4000-8000-000000000001';
SELECT throws_ok(
  $$SELECT public.import_library_backup(jsonb_build_array(
    jsonb_build_object('sourceIndex', 10, 'title', 'Atomic First', 'subtitle', NULL, 'authors', jsonb_build_array('Atomic Author'), 'edition', jsonb_build_object('isbn13', '9780140328721', 'isbn10', NULL, 'publisher', NULL, 'publicationYear', 2020, 'language', 'en', 'description', NULL, 'coverUrl', NULL), 'status', 'want_to_read', 'addedAt', '2026-01-01T00:00:00Z', 'startedAt', NULL, 'readAt', NULL, 'rating', NULL, 'categories', '[]'::jsonb, 'genres', '[]'::jsonb, 'importedSharedState', false, 'notes', '[]'::jsonb, 'quotes', '[]'::jsonb),
    jsonb_build_object('sourceIndex', 11, 'title', 'Atomic Failure', 'subtitle', NULL, 'authors', jsonb_build_array('Atomic Author'), 'edition', jsonb_build_object('isbn13', '9780141036144', 'isbn10', NULL, 'publisher', NULL, 'publicationYear', 2020, 'language', 'en', 'description', NULL, 'coverUrl', NULL), 'status', 'want_to_read', 'addedAt', '2026-01-01T00:00:00Z', 'startedAt', NULL, 'readAt', NULL, 'rating', NULL, 'categories', jsonb_build_array(repeat('x', 61)), 'genres', '[]'::jsonb, 'importedSharedState', false, 'notes', '[]'::jsonb, 'quotes', '[]'::jsonb)
  ))$$,
  '23514', NULL, 'a persistence constraint failure aborts the import instead of returning success'
);
RESET ROLE;
SELECT results_eq($$SELECT count(*)::integer FROM public.user_library_entries WHERE user_id = '13000000-0000-4000-8000-000000000001'$$, $$SELECT entry_count FROM v12g_atomic_before$$, 'failed import rolls back earlier items in the same atomic call');

SELECT * FROM finish();
ROLLBACK;
