BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(38);

INSERT INTO auth.users (id, email) VALUES
  ('12000000-0000-4000-8000-000000000001', 'bulk-user-1@example.test'),
  ('12000000-0000-4000-8000-000000000002', 'bulk-user-2@example.test');

INSERT INTO public.works (id, canonical_title, normalized_canonical_title) VALUES
  ('22000000-0000-4000-8000-000000000001', 'Bulk Work One', 'bulk work one'),
  ('22000000-0000-4000-8000-000000000002', 'Bulk Work Two', 'bulk work two');

INSERT INTO public.books (id, work_id, title, metadata_source) VALUES
  ('32000000-0000-4000-8000-000000000001', '22000000-0000-4000-8000-000000000001', 'Bulk Edition One', 'manual'),
  ('32000000-0000-4000-8000-000000000002', '22000000-0000-4000-8000-000000000002', 'Bulk Edition Two', 'manual');

INSERT INTO public.user_library_entries (
  id, user_id, work_id, book_id, preferred_edition_id, status, started_at, read_at, rating, is_shared, share_token
) VALUES
  ('42000000-0000-4000-8000-000000000001', '12000000-0000-4000-8000-000000000001', '22000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', 'read', '2026-01-10', '2026-02-10', 5, true, '72000000-0000-4000-8000-000000000001'),
  ('42000000-0000-4000-8000-000000000002', '12000000-0000-4000-8000-000000000001', '22000000-0000-4000-8000-000000000002', '32000000-0000-4000-8000-000000000002', '32000000-0000-4000-8000-000000000002', 'want_to_read', NULL, NULL, 4, false, '72000000-0000-4000-8000-000000000002'),
  ('42000000-0000-4000-8000-000000000003', '12000000-0000-4000-8000-000000000002', '22000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', 'reading', NULL, NULL, NULL, false, '72000000-0000-4000-8000-000000000003');

INSERT INTO public.library_categories (id, user_id, name, normalized_name) VALUES
  ('62000000-0000-4000-8000-000000000001', '12000000-0000-4000-8000-000000000001', 'Philosophy', 'ignored'),
  ('62000000-0000-4000-8000-000000000002', '12000000-0000-4000-8000-000000000001', 'Favorites', 'ignored'),
  ('62000000-0000-4000-8000-000000000003', '12000000-0000-4000-8000-000000000002', 'Private Other', 'ignored');

INSERT INTO public.user_library_entry_categories (entry_id, category_id) VALUES
  ('42000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000002');

INSERT INTO public.library_notes (id, entry_id, user_id, body) VALUES
  ('52000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000001', '12000000-0000-4000-8000-000000000001', 'Private bulk note');
INSERT INTO public.library_quotes (id, entry_id, user_id, quote_text) VALUES
  ('52000000-0000-4000-8000-000000000002', '42000000-0000-4000-8000-000000000001', '12000000-0000-4000-8000-000000000001', 'Private bulk quote');

INSERT INTO public.genres (id, name, normalized_name) VALUES
  ('82000000-0000-4000-8000-000000000001', 'Philosophy', 'ignored');
INSERT INTO public.work_genres (work_id, genre_id, source) VALUES
  ('22000000-0000-4000-8000-000000000001', '82000000-0000-4000-8000-000000000001', 'system');

SELECT has_function(
  'public',
  'bulk_organize_library_entries',
  ARRAY['uuid[]', 'text', 'uuid', 'book_status'],
  'bulk organization RPC exists with one bounded mutation contract'
);
SELECT ok(
  NOT has_function_privilege('anon', 'public.bulk_organize_library_entries(uuid[],text,uuid,public.book_status)', 'EXECUTE'),
  'anonymous role cannot execute bulk organization'
);
SELECT ok(
  has_function_privilege('authenticated', 'public.bulk_organize_library_entries(uuid[],text,uuid,public.book_status)', 'EXECUTE'),
  'authenticated role may execute bulk organization'
);

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '';
SELECT throws_ok(
  $$SELECT public.bulk_organize_library_entries(ARRAY['42000000-0000-4000-8000-000000000001']::uuid[], 'delete')$$,
  '42501', NULL, 'missing authenticated identity is rejected'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '12000000-0000-4000-8000-000000000001';

SELECT throws_ok(
  $$SELECT public.bulk_organize_library_entries(ARRAY[]::uuid[], 'delete')$$,
  '22023', NULL, 'empty selection is rejected'
);
SELECT throws_ok(
  $$SELECT public.bulk_organize_library_entries(ARRAY(SELECT gen_random_uuid() FROM generate_series(1, 101)), 'delete')$$,
  '22023', NULL, 'selection over the 100 entry limit is rejected without truncation'
);
SELECT throws_ok(
  $$SELECT public.bulk_organize_library_entries(ARRAY['42000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000001']::uuid[], 'delete')$$,
  '22023', NULL, 'duplicate entry IDs are rejected'
);
SELECT throws_ok(
  $$SELECT public.bulk_organize_library_entries(ARRAY['42000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000003']::uuid[], 'change_status', NULL, 'read')$$,
  '42501', NULL, 'mixed-owner selection is rejected atomically'
);
SELECT results_eq(
  $$SELECT status::text FROM public.user_library_entries WHERE id = '42000000-0000-4000-8000-000000000001'$$,
  ARRAY['read'::text],
  'failed mixed-owner status action changes no owned row'
);
SELECT throws_ok(
  $$SELECT public.bulk_organize_library_entries(ARRAY['42000000-0000-4000-8000-000000000001']::uuid[], 'add_category', '62000000-0000-4000-8000-000000000003')$$,
  '42501', NULL, 'cross-user Category is rejected'
);

SELECT results_eq(
  $$SELECT (public.bulk_organize_library_entries(ARRAY['42000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000002']::uuid[], 'add_category', '62000000-0000-4000-8000-000000000001')->>'affectedCount')::integer$$,
  ARRAY[2],
  'bulk Category add returns the truthful affected count'
);
SELECT results_eq(
  $$SELECT count(*)::integer FROM public.user_library_entry_categories WHERE category_id = '62000000-0000-4000-8000-000000000001'$$,
  ARRAY[2],
  'bulk Category add assigns every selected entry'
);
SELECT results_eq(
  $$SELECT (public.bulk_organize_library_entries(ARRAY['42000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000002']::uuid[], 'add_category', '62000000-0000-4000-8000-000000000001')->>'affectedCount')::integer$$,
  ARRAY[0],
  'repeated Category add is idempotent and reports zero'
);
SELECT results_eq(
  $$SELECT count(*)::integer FROM public.user_library_entry_categories WHERE category_id = '62000000-0000-4000-8000-000000000002'$$,
  ARRAY[1],
  'bulk Category add preserves unrelated assignments'
);
SELECT results_eq(
  $$SELECT (public.bulk_organize_library_entries(ARRAY['42000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000002']::uuid[], 'remove_category', '62000000-0000-4000-8000-000000000001')->>'affectedCount')::integer$$,
  ARRAY[2],
  'bulk Category remove returns the truthful affected count'
);
SELECT results_eq(
  $$SELECT count(*)::integer FROM public.user_library_entry_categories WHERE category_id = '62000000-0000-4000-8000-000000000001'$$,
  ARRAY[0],
  'bulk Category remove removes only the requested assignment'
);
SELECT results_eq(
  $$SELECT (public.bulk_organize_library_entries(ARRAY['42000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000002']::uuid[], 'remove_category', '62000000-0000-4000-8000-000000000001')->>'affectedCount')::integer$$,
  ARRAY[0],
  'repeated Category removal is idempotent and reports zero'
);

SELECT results_eq(
  $$SELECT (public.bulk_organize_library_entries(ARRAY['42000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000002']::uuid[], 'change_status', NULL, 'reading')->>'affectedCount')::integer$$,
  ARRAY[2],
  'bulk Reading updates both entries once'
);
SELECT results_eq(
  $$SELECT COALESCE(started_at::text, 'null') || '|' || COALESCE(read_at::text, 'null') FROM public.user_library_entries WHERE id IN ('42000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000002') ORDER BY id$$,
  ARRAY['2026-01-10|2026-02-10'::text, 'null|null'::text],
  'bulk Reading fabricates no start date and preserves historical lifecycle fields'
);
SELECT results_eq(
  $$SELECT (public.bulk_organize_library_entries(ARRAY['42000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000002']::uuid[], 'change_status', NULL, 'want_to_read')->>'affectedCount')::integer$$,
  ARRAY[2],
  'bulk Want to Read updates both entries once'
);
SELECT results_eq(
  $$SELECT (public.bulk_organize_library_entries(ARRAY['42000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000002']::uuid[], 'change_status', NULL, 'to_buy')->>'affectedCount')::integer$$,
  ARRAY[2],
  'bulk To Buy updates both entries once'
);
SELECT results_eq(
  $$SELECT (public.bulk_organize_library_entries(ARRAY['42000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000002']::uuid[], 'change_status', NULL, 'read')->>'affectedCount')::integer$$,
  ARRAY[2],
  'bulk Read updates both entries once'
);
SELECT results_eq(
  $$SELECT read_at::text FROM public.user_library_entries WHERE id = '42000000-0000-4000-8000-000000000001'$$,
  ARRAY['2026-02-10'::text],
  'bulk Read preserves an existing historical completion date'
);
SELECT results_eq(
  $$SELECT read_at FROM public.user_library_entries WHERE id = '42000000-0000-4000-8000-000000000002'$$,
  ARRAY[CURRENT_DATE],
  'bulk Read follows the existing single-entry trigger and defaults a missing completion date'
);
SELECT results_eq(
  $$SELECT (public.bulk_organize_library_entries(ARRAY['42000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000002']::uuid[], 'change_status', NULL, 'read')->>'affectedCount')::integer$$,
  ARRAY[0],
  'repeated bulk status is a truthful no-op'
);
SELECT results_eq(
  $$SELECT count(*)::integer FROM public.user_library_entry_categories WHERE category_id = '62000000-0000-4000-8000-000000000002'$$,
  ARRAY[1],
  'bulk status preserves Categories'
);
SELECT results_eq(
  $$SELECT string_agg(rating::text, ',' ORDER BY id) FROM public.user_library_entries WHERE id IN ('42000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000002')$$,
  ARRAY['5,4'::text],
  'bulk status preserves Ratings'
);
SELECT results_eq(
  $$SELECT count(*)::integer FROM public.library_notes WHERE id = '52000000-0000-4000-8000-000000000001'$$,
  ARRAY[1],
  'bulk status preserves Notes'
);
SELECT results_eq(
  $$SELECT count(*)::integer FROM public.library_quotes WHERE id = '52000000-0000-4000-8000-000000000002'$$,
  ARRAY[1],
  'bulk status preserves Quotes'
);
SELECT results_eq(
  $$SELECT count(*)::integer FROM public.work_genres WHERE work_id = '22000000-0000-4000-8000-000000000001'$$,
  ARRAY[1],
  'bulk organization preserves canonical Genres'
);
SELECT results_eq(
  $$SELECT is_shared::text || '|' || share_token::text FROM public.user_library_entries WHERE id = '42000000-0000-4000-8000-000000000001'$$,
  ARRAY['true|72000000-0000-4000-8000-000000000001'::text],
  'bulk organization preserves sharing state and token'
);

RESET ROLE;
SELECT results_eq(
  $$SELECT count(*)::integer FROM public.metadata_enrichment_evidence$$,
  ARRAY[0],
  'bulk organization creates no metadata enrichment evidence'
);

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '12000000-0000-4000-8000-000000000001';
SELECT results_eq(
  $$SELECT (public.bulk_organize_library_entries(ARRAY['42000000-0000-4000-8000-000000000001']::uuid[], 'delete')->>'affectedCount')::integer$$,
  ARRAY[1],
  'bulk delete reports the exact deleted personal entry count'
);
RESET ROLE;
SELECT results_eq(
  $$SELECT count(*)::integer FROM public.user_library_entries WHERE id = '42000000-0000-4000-8000-000000000002'$$,
  ARRAY[1],
  'bulk delete preserves unrelated owner entries'
);
SELECT results_eq(
  $$SELECT count(*)::integer FROM public.user_library_entries WHERE id = '42000000-0000-4000-8000-000000000003'$$,
  ARRAY[1],
  'bulk delete preserves another users entry'
);
SELECT results_eq(
  $$SELECT count(*)::integer FROM public.works WHERE id = '22000000-0000-4000-8000-000000000001'$$,
  ARRAY[1],
  'bulk delete preserves the canonical Work'
);
SELECT results_eq(
  $$SELECT count(*)::integer FROM public.books WHERE id = '32000000-0000-4000-8000-000000000001'$$,
  ARRAY[1],
  'bulk delete preserves the edition'
);
SELECT results_eq(
  $$SELECT (SELECT count(*) FROM public.library_notes WHERE entry_id = '42000000-0000-4000-8000-000000000001')::integer + (SELECT count(*) FROM public.library_quotes WHERE entry_id = '42000000-0000-4000-8000-000000000001')::integer$$,
  ARRAY[0],
  'bulk delete follows existing cascade cleanup for personal annotations'
);

SELECT * FROM finish();
ROLLBACK;
