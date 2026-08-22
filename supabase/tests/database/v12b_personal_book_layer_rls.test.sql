BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(32);

INSERT INTO auth.users (id, email) VALUES
  ('11000000-0000-4000-8000-000000000001', 'personal-user-1@example.test'),
  ('11000000-0000-4000-8000-000000000002', 'personal-user-2@example.test');

INSERT INTO public.works (id, canonical_title, normalized_canonical_title) VALUES
  ('21000000-0000-4000-8000-000000000001', 'Personal Layer Work', 'personal layer work');

INSERT INTO public.books (id, work_id, title, metadata_source) VALUES
  ('31000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001', 'Personal Layer Edition', 'manual');

INSERT INTO public.user_library_entries (id, user_id, work_id, book_id, preferred_edition_id, is_shared, share_token) VALUES
  ('41000000-0000-4000-8000-000000000001', '11000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000001', true, '71000000-0000-4000-8000-000000000001'),
  ('41000000-0000-4000-8000-000000000002', '11000000-0000-4000-8000-000000000002', '21000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000001', false, '71000000-0000-4000-8000-000000000002');

SELECT has_column('public', 'user_library_entries', 'rating', 'rating column exists on personal library entries');
SELECT col_type_is('public', 'user_library_entries', 'rating', 'smallint', 'rating uses a compact discrete type');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '11000000-0000-4000-8000-000000000001';

SELECT lives_ok(
  $$UPDATE public.user_library_entries SET rating = NULL WHERE id = '41000000-0000-4000-8000-000000000001'$$,
  'owner may keep rating unset'
);
SELECT lives_ok(
  $$UPDATE public.user_library_entries SET rating = 1 WHERE id = '41000000-0000-4000-8000-000000000001'$$,
  'owner may set the minimum rating'
);
SELECT lives_ok(
  $$UPDATE public.user_library_entries SET rating = 5 WHERE id = '41000000-0000-4000-8000-000000000001'$$,
  'owner may set the maximum rating'
);
SELECT throws_ok(
  $$UPDATE public.user_library_entries SET rating = 0 WHERE id = '41000000-0000-4000-8000-000000000001'$$,
  '23514', NULL, 'rating rejects zero'
);
SELECT throws_ok(
  $$UPDATE public.user_library_entries SET rating = 6 WHERE id = '41000000-0000-4000-8000-000000000001'$$,
  '23514', NULL, 'rating rejects six'
);
SELECT is_empty(
  $$UPDATE public.user_library_entries SET rating = 4 WHERE id = '41000000-0000-4000-8000-000000000002' RETURNING id$$,
  'owner cannot rate another users entry'
);

SELECT lives_ok(
  $$INSERT INTO public.library_notes (id, user_id, entry_id, body) VALUES ('51000000-0000-4000-8000-000000000001', auth.uid(), '41000000-0000-4000-8000-000000000001', 'First private note')$$,
  'owner creates a private note'
);
SELECT results_eq(
  $$SELECT body FROM public.library_notes WHERE id = '51000000-0000-4000-8000-000000000001'$$,
  ARRAY['First private note'::text],
  'owner reads an own note'
);
SELECT lives_ok(
  $$UPDATE public.library_notes SET body = 'Updated private note' WHERE id = '51000000-0000-4000-8000-000000000001'$$,
  'owner updates an own note'
);
SELECT lives_ok(
  $$INSERT INTO public.library_notes (id, user_id, entry_id, body) VALUES ('51000000-0000-4000-8000-000000000002', auth.uid(), '41000000-0000-4000-8000-000000000001', 'Delete me')$$,
  'owner creates a second note for delete coverage'
);
SELECT lives_ok(
  $$DELETE FROM public.library_notes WHERE id = '51000000-0000-4000-8000-000000000002'$$,
  'owner deletes an own note'
);
SELECT throws_ok(
  $$INSERT INTO public.library_notes (user_id, entry_id, body) VALUES (auth.uid(), '41000000-0000-4000-8000-000000000002', 'Wrong owner')$$,
  '42501', NULL, 'direct insertion against another users entry fails'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '11000000-0000-4000-8000-000000000002';

SELECT is_empty(
  $$SELECT id FROM public.library_notes WHERE id = '51000000-0000-4000-8000-000000000001'$$,
  'another user cannot read a private note'
);
SELECT is_empty(
  $$UPDATE public.library_notes SET body = 'Hacked' WHERE id = '51000000-0000-4000-8000-000000000001' RETURNING id$$,
  'another user cannot update a private note'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '11000000-0000-4000-8000-000000000001';

SELECT lives_ok(
  $$INSERT INTO public.library_quotes (id, user_id, entry_id, quote_text, location) VALUES ('61000000-0000-4000-8000-000000000001', auth.uid(), '41000000-0000-4000-8000-000000000001', 'A private quotation', 'Page 42')$$,
  'owner creates a private quote'
);
SELECT results_eq(
  $$SELECT quote_text || '|' || location FROM public.library_quotes WHERE id = '61000000-0000-4000-8000-000000000001'$$,
  ARRAY['A private quotation|Page 42'::text],
  'owner reads an own quote'
);
SELECT lives_ok(
  $$UPDATE public.library_quotes SET location = 'Chapter 3' WHERE id = '61000000-0000-4000-8000-000000000001'$$,
  'owner updates an own quote'
);
SELECT lives_ok(
  $$INSERT INTO public.library_quotes (id, user_id, entry_id, quote_text) VALUES ('61000000-0000-4000-8000-000000000002', auth.uid(), '41000000-0000-4000-8000-000000000001', 'Delete me')$$,
  'owner creates a second quote for delete coverage'
);
SELECT lives_ok(
  $$DELETE FROM public.library_quotes WHERE id = '61000000-0000-4000-8000-000000000002'$$,
  'owner deletes an own quote'
);
SELECT throws_ok(
  $$INSERT INTO public.library_quotes (user_id, entry_id, quote_text) VALUES (auth.uid(), '41000000-0000-4000-8000-000000000002', 'Wrong owner')$$,
  '42501', NULL, 'quote insertion against another users entry fails'
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '11000000-0000-4000-8000-000000000002';

SELECT is_empty(
  $$SELECT id FROM public.library_quotes WHERE id = '61000000-0000-4000-8000-000000000001'$$,
  'another user cannot read a private quote'
);

RESET ROLE;
SET LOCAL ROLE anon;
SET LOCAL request.jwt.claim.sub = '';

SELECT throws_ok(
  $$SELECT * FROM public.library_notes$$,
  '42501', NULL, 'anonymous readers cannot access private notes'
);
SELECT throws_ok(
  $$SELECT * FROM public.library_quotes$$,
  '42501', NULL, 'anonymous readers cannot access private quotes'
);
SELECT throws_ok(
  $$SELECT * FROM public.user_library_entries$$,
  '42501', NULL, 'anonymous readers cannot directly select personal entry rows'
);
SELECT results_eq(
  $$SELECT title FROM public.get_public_shared_entry('71000000-0000-4000-8000-000000000001')$$,
  ARRAY['Personal Layer Edition'::text],
  'sanitized public function preserves explicit book sharing'
);
SELECT ok(
  NOT ((SELECT to_jsonb(public_entry) FROM public.get_public_shared_entry('71000000-0000-4000-8000-000000000001') AS public_entry) ?| ARRAY['rating', 'notes', 'quotes', 'note_id', 'quote_id']),
  'share token returns no rating, annotations, or annotation identifiers'
);

RESET ROLE;
SELECT lives_ok(
  $$DELETE FROM public.library_notes WHERE id = '51000000-0000-4000-8000-000000000001'; DELETE FROM public.library_quotes WHERE id = '61000000-0000-4000-8000-000000000001'$$,
  'deleting annotations succeeds independently'
);
SELECT results_eq(
  $$SELECT count(*) FROM public.user_library_entries WHERE id = '41000000-0000-4000-8000-000000000001'$$,
  ARRAY[1::bigint],
  'deleting annotations preserves the library entry'
);
SELECT results_eq(
  $$SELECT count(*) FROM public.books WHERE id = '31000000-0000-4000-8000-000000000001'$$,
  ARRAY[1::bigint],
  'deleting annotations preserves the edition'
);
SELECT results_eq(
  $$SELECT count(*) FROM public.works WHERE id = '21000000-0000-4000-8000-000000000001'$$,
  ARRAY[1::bigint],
  'deleting annotations preserves the canonical work'
);

SELECT * FROM finish();
ROLLBACK;
