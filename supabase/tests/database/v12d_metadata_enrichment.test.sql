BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT plan(31);

INSERT INTO auth.users (id, email) VALUES
  ('12000000-0000-4000-8000-000000000001', 'enrichment-user-1@example.test'),
  ('12000000-0000-4000-8000-000000000002', 'enrichment-user-2@example.test');

INSERT INTO public.works (id, canonical_title, normalized_canonical_title) VALUES
  ('22000000-0000-4000-8000-000000000001', 'Enrichment Test Work', 'enrichment test work');

INSERT INTO public.books (
  id, work_id, title, subtitle, description, cover_url, cover_source,
  publication_year, language, publisher, primary_isbn, metadata_source
) VALUES (
  '32000000-0000-4000-8000-000000000001',
  '22000000-0000-4000-8000-000000000001',
  'Enrichment Test Work',
  NULL,
  'Enrichment Test Work - Test Author (Old Publisher, 2001)',
  'http://broken.example.test/cover.jpg',
  'provider',
  NULL,
  NULL,
  NULL,
  '9780132350884',
  'manual'
);

INSERT INTO public.user_library_entries (
  id, user_id, work_id, book_id, preferred_edition_id, status, started_at,
  read_at, rating, is_shared, share_token
) VALUES (
  '42000000-0000-4000-8000-000000000001',
  '12000000-0000-4000-8000-000000000001',
  '22000000-0000-4000-8000-000000000001',
  '32000000-0000-4000-8000-000000000001',
  '32000000-0000-4000-8000-000000000001',
  'reading',
  '2026-08-01',
  '2026-08-20',
  5,
  TRUE,
  '72000000-0000-4000-8000-000000000001'
);

INSERT INTO public.library_categories (id, user_id, name, normalized_name) VALUES (
  '62000000-0000-4000-8000-000000000001',
  '12000000-0000-4000-8000-000000000001',
  'Keep Me',
  'ignored'
);
INSERT INTO public.user_library_entry_categories (entry_id, category_id) VALUES (
  '42000000-0000-4000-8000-000000000001',
  '62000000-0000-4000-8000-000000000001'
);
INSERT INTO public.library_notes (id, user_id, entry_id, body) VALUES (
  '52000000-0000-4000-8000-000000000001',
  '12000000-0000-4000-8000-000000000001',
  '42000000-0000-4000-8000-000000000001',
  'Private note remains'
);
INSERT INTO public.library_quotes (id, user_id, entry_id, quote_text) VALUES (
  '52000000-0000-4000-8000-000000000002',
  '12000000-0000-4000-8000-000000000001',
  '42000000-0000-4000-8000-000000000001',
  'Private quote remains'
);

SELECT ok(
  TO_REGCLASS('public.metadata_enrichment_evidence') IS NOT NULL,
  'private metadata enrichment evidence table exists'
);
SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.metadata_enrichment_evidence'::regclass),
  'metadata enrichment evidence has RLS enabled'
);
SELECT ok(
  has_table_privilege('service_role', 'public.metadata_enrichment_evidence', 'SELECT,INSERT'),
  'service role may audit and append enrichment evidence'
);
SELECT ok(
  NOT has_table_privilege('service_role', 'public.metadata_enrichment_evidence', 'UPDATE,DELETE,TRUNCATE'),
  'enrichment evidence is append-only for the service role'
);
SELECT ok(
  NOT has_function_privilege('anon', 'public.apply_library_metadata_enrichment(uuid,uuid,uuid,uuid,text,text,text,integer,text,text,text,jsonb,jsonb)', 'EXECUTE'),
  'anonymous role cannot execute canonical enrichment'
);
SELECT ok(
  NOT has_function_privilege('authenticated', 'public.apply_library_metadata_enrichment(uuid,uuid,uuid,uuid,text,text,text,integer,text,text,text,jsonb,jsonb)', 'EXECUTE'),
  'ordinary authenticated role cannot bypass the server enrichment boundary'
);
SELECT ok(
  has_function_privilege('service_role', 'public.apply_library_metadata_enrichment(uuid,uuid,uuid,uuid,text,text,text,integer,text,text,text,jsonb,jsonb)', 'EXECUTE'),
  'service role may execute the atomic enrichment boundary'
);

SET LOCAL ROLE service_role;
SELECT lives_ok(
  $$SELECT public.apply_library_metadata_enrichment(
    '12000000-0000-4000-8000-000000000001',
    '42000000-0000-4000-8000-000000000001',
    '32000000-0000-4000-8000-000000000001',
    '22000000-0000-4000-8000-000000000001',
    'A real subtitle',
    'A genuine provider description with enough descriptive context.',
    'Trusted Publisher',
    2008,
    'en',
    'https://project.supabase.co/storage/v1/object/public/book-covers/user/cover.jpg',
    'user/cover.jpg',
    '[
      {"fieldName":"subtitle","canonicalValue":"A real subtitle","sourceProvider":"google_books","providerRecordId":"gb-1","sourceUrl":"https://books.google.test/gb-1","sourceValue":null,"confidence":"high","mappingStrategy":null},
      {"fieldName":"description","canonicalValue":"A genuine provider description with enough descriptive context.","sourceProvider":"google_books","providerRecordId":"gb-1","sourceUrl":"https://books.google.test/gb-1","sourceValue":null,"confidence":"high","mappingStrategy":null},
      {"fieldName":"publisher","canonicalValue":"Trusted Publisher","sourceProvider":"google_books","providerRecordId":"gb-1","sourceUrl":"https://books.google.test/gb-1","sourceValue":null,"confidence":"high","mappingStrategy":null},
      {"fieldName":"publication_year","canonicalValue":"2008","sourceProvider":"google_books","providerRecordId":"gb-1","sourceUrl":"https://books.google.test/gb-1","sourceValue":null,"confidence":"high","mappingStrategy":null},
      {"fieldName":"language","canonicalValue":"en","sourceProvider":"google_books","providerRecordId":"gb-1","sourceUrl":"https://books.google.test/gb-1","sourceValue":null,"confidence":"high","mappingStrategy":null},
      {"fieldName":"cover_url","canonicalValue":"https://project.supabase.co/storage/v1/object/public/book-covers/user/cover.jpg","sourceProvider":"google_books","providerRecordId":"gb-1","sourceUrl":"https://books.google.test/gb-1","sourceValue":null,"confidence":"high","mappingStrategy":null}
    ]'::jsonb,
    '[
      {"name":"Science Fiction","sourceProvider":"google_books","providerRecordId":"gb-1","sourceUrl":"https://books.google.test/gb-1","sourceValue":"Fiction / Science Fiction / General","confidence":"high","mappingStrategy":"controlled_exact_subject_v1"},
      {"name":"Dystopian","sourceProvider":"open_library","providerRecordId":"ol-1","sourceUrl":"https://openlibrary.org/works/ol-1","sourceValue":"Dystopian","confidence":"high","mappingStrategy":"controlled_exact_subject_v1"}
    ]'::jsonb
  )$$,
  'owner-scoped canonical enrichment persists atomically'
);
RESET ROLE;

SELECT results_eq($$SELECT subtitle FROM public.books WHERE id = '32000000-0000-4000-8000-000000000001'$$, ARRAY['A real subtitle'::text], 'missing subtitle is filled');
SELECT results_eq($$SELECT description FROM public.books WHERE id = '32000000-0000-4000-8000-000000000001'$$, ARRAY['A genuine provider description with enough descriptive context.'::text], 'synthetic description is replaced by genuine provider text');
SELECT results_eq($$SELECT publisher FROM public.books WHERE id = '32000000-0000-4000-8000-000000000001'$$, ARRAY['Trusted Publisher'::text], 'missing publisher is filled');
SELECT results_eq($$SELECT publication_year FROM public.books WHERE id = '32000000-0000-4000-8000-000000000001'$$, ARRAY[2008], 'missing publication year is filled');
SELECT results_eq($$SELECT language FROM public.books WHERE id = '32000000-0000-4000-8000-000000000001'$$, ARRAY['en'::text], 'missing language is filled');
SELECT results_eq($$SELECT cover_source || '|' || cover_storage_path FROM public.books WHERE id = '32000000-0000-4000-8000-000000000001'$$, ARRAY['provider_mirrored|user/cover.jpg'::text], 'invalid cover is replaced by a validated mirrored cover');
SELECT results_eq($$SELECT title || '|' || primary_isbn FROM public.books WHERE id = '32000000-0000-4000-8000-000000000001'$$, ARRAY['Enrichment Test Work|9780132350884'::text], 'title and exact physical ISBN remain unchanged');
SELECT results_eq($$SELECT work_id::text || '|' || preferred_edition_id::text FROM public.user_library_entries WHERE id = '42000000-0000-4000-8000-000000000001'$$, ARRAY['22000000-0000-4000-8000-000000000001|32000000-0000-4000-8000-000000000001'::text], 'Work and preferred edition identity remain unchanged');
SELECT results_eq($$SELECT status::text || '|' || started_at::text || '|' || read_at::text || '|' || rating::text FROM public.user_library_entries WHERE id = '42000000-0000-4000-8000-000000000001'$$, ARRAY['reading|2026-08-01|2026-08-20|5'::text], 'status lifecycle and private rating remain unchanged');
SELECT results_eq($$SELECT body FROM public.library_notes WHERE id = '52000000-0000-4000-8000-000000000001'$$, ARRAY['Private note remains'::text], 'private Note remains unchanged');
SELECT results_eq($$SELECT quote_text FROM public.library_quotes WHERE id = '52000000-0000-4000-8000-000000000002'$$, ARRAY['Private quote remains'::text], 'private Quote remains unchanged');
SELECT results_eq($$SELECT count(*) FROM public.user_library_entry_categories WHERE entry_id = '42000000-0000-4000-8000-000000000001'$$, ARRAY[1::bigint], 'personal Category assignment remains unchanged');
SELECT results_eq($$SELECT name FROM public.genres ORDER BY name$$, ARRAY['Dystopian'::text, 'Science Fiction'::text], 'controlled canonical Genres are created');
SELECT results_eq($$SELECT count(*) FROM public.work_genres WHERE work_id = '22000000-0000-4000-8000-000000000001'$$, ARRAY[2::bigint], 'Genres attach to Work identity');
SELECT results_eq($$SELECT count(*) FROM public.metadata_enrichment_evidence WHERE work_id = '22000000-0000-4000-8000-000000000001'$$, ARRAY[8::bigint], 'accepted fields and Genre mappings retain private provenance');
SELECT results_eq($$SELECT source_provider || '|' || source_value || '|' || mapping_strategy FROM public.metadata_enrichment_evidence WHERE field_name = 'genre' AND canonical_value = 'Science Fiction'$$, ARRAY['google_books|Fiction / Science Fiction / General|controlled_exact_subject_v1'::text], 'Genre provenance retains provider subject and mapping strategy');

SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT * FROM public.metadata_enrichment_evidence$$,
  '42501',
  NULL,
  'provenance internals are not publicly readable'
);
RESET ROLE;

SET LOCAL ROLE service_role;
SELECT lives_ok(
  $$SELECT public.apply_library_metadata_enrichment(
    '12000000-0000-4000-8000-000000000001',
    '42000000-0000-4000-8000-000000000001',
    '32000000-0000-4000-8000-000000000001',
    '22000000-0000-4000-8000-000000000001',
    'A real subtitle',
    'A genuine provider description with enough descriptive context.',
    'Trusted Publisher',
    2008,
    'en',
    'https://project.supabase.co/storage/v1/object/public/book-covers/user/cover.jpg',
    'user/cover.jpg',
    '[]'::jsonb,
    '[{"name":"Science Fiction","sourceProvider":"google_books","providerRecordId":"gb-1","sourceValue":"Science Fiction","confidence":"high","mappingStrategy":"controlled_exact_subject_v1"}]'::jsonb
  )$$,
  'repeating identical enrichment is a safe no-op'
);
RESET ROLE;

SELECT results_eq($$SELECT count(*) FROM public.metadata_enrichment_evidence WHERE work_id = '22000000-0000-4000-8000-000000000001'$$, ARRAY[8::bigint], 'no-op enrichment creates no meaningless evidence write');
SELECT results_eq($$SELECT count(*) FROM public.work_genres WHERE work_id = '22000000-0000-4000-8000-000000000001'$$, ARRAY[2::bigint], 'duplicate Genre assignment is prevented');

SET LOCAL ROLE service_role;
SELECT throws_ok(
  $$SELECT public.apply_library_metadata_enrichment(
    '12000000-0000-4000-8000-000000000002',
    '42000000-0000-4000-8000-000000000001',
    '32000000-0000-4000-8000-000000000001',
    '22000000-0000-4000-8000-000000000001'
  )$$,
  'P0002',
  'Library entry not found',
  'another owner identity cannot enrich the entry'
);
SELECT throws_ok(
  $$SELECT public.apply_library_metadata_enrichment(
    '12000000-0000-4000-8000-000000000001',
    '42000000-0000-4000-8000-000000000001',
    '32000000-0000-4000-8000-000000000009',
    '22000000-0000-4000-8000-000000000001'
  )$$,
  '22023',
  'Canonical enrichment identity changed',
  'preferred edition mismatch is rejected'
);
RESET ROLE;

SELECT ok(
  NOT ((SELECT TO_JSONB(public_entry) FROM public.get_public_shared_entry('72000000-0000-4000-8000-000000000001') AS public_entry) ?| ARRAY['rating', 'notes', 'quotes', 'categories', 'provenance', 'metadata_enrichment_evidence']),
  'public Book payload contains canonical metadata but no private fields or provenance internals'
);

SELECT * FROM finish();
ROLLBACK;
