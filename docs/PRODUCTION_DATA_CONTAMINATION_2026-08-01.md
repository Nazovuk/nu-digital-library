# Production Data Contamination Incident Report (2026-08-01)

## Executive Summary
On August 1, 2026, automated integration test runs executing against the local workspace environment were invoked with production database configuration (`.env.local`), resulting in synthetic test records being written directly into the live Supabase production database. No legitimate user data was destroyed.

## Pre-Cleanup Production Snapshot
- **books (editions)**: 56
- **works**: 54
- **work_titles**: 54
- **work_authors**: 54
- **author_aliases**: 50
- **edition_identifiers**: 10
- **user_library_entries**: 51
- **user_owned_editions**: 52

## Contamination Classification & Dry-Run Graph

| Work ID | Edition ID | Entry ID | Title | Author | Created At | Test Source | Proposed Action | Risk |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `90ec7de9` | `e25ea9db` | `5a9cd729` | Physical Test 8B: Thinking, Fast and Slow | Daniel Kahneman Test8B | 2026-08-01T11:58:43.080137+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `42b82a89` | `097a92bb` | `d32c3441` | Atomic Habits Test Work | James Clear Test | 2026-08-01T11:43:33.216141+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `f4470fee` | `01e1f0c9` | `6235de1d` | Dune Deluxe Edition | Frank Herbert | 2026-08-01T11:43:33.373142+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `d0b97aaa` | `888adc3f` | `5a1bc0aa` | Dune Hardcover Edition | Frank Herbert | 2026-08-01T11:43:33.424125+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `1825107a` | `644a307a` | `4758f0ed` | Dune Test Title: Deluxe Edition | Frank Herbert Test | 2026-08-01T11:43:53.851394+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `1825107a` | `2653033a` | `4758f0ed` | Dune Test Title: Hardcover Edition | Frank Herbert Test | 2026-08-01T11:43:53.893195+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `d68c0f87` | `dc81d539` | `f3be4d0f` | Concurrency Test Book | Concurrent Author | 2026-08-01T11:58:09.767578+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `3b84fd77` | `772372ca` | `c818a21f` | The Great Gatsby | F. Scott Fitzgerald | 2026-08-01T11:58:09.851455+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `8e2771d0` | `c87fd752` | `a4e12ecb` | Physical Test 8B: Outliers | Malcolm Gladwell Test8B | 2026-08-01T11:58:43.032721+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `58838132` | `95374b79` | `98660939` | Physical Test 8B: Bazen Olmaz | Bülent Eczacıbaşı Test8B | 2026-08-01T11:58:43.157371+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `8f93cc7f` | `4f13e7c1` | `d57ae710` | Physical Test 8B: Bunu Herkes Bilir | İlber Ortaylı Test8B | 2026-08-01T11:58:43.240818+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `36420e71` | `6240fac8` | `d395c386` | Physical Test 8B: The Personal MBA | Josh Kaufman Test8B | 2026-08-01T11:58:43.31902+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `a8c4847b` | `d6fdef30` | `8c80e30d` | Physical Test 8B: Yaşar Ne Yaşar Ne Yaşamaz | Aziz Nesin Test8B | 2026-08-01T11:58:43.356082+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `6abd613c` | `2446705e` | `b85ece7d` | Physical Test 8B: The Snowball | Alice Schroeder Test8B | 2026-08-01T11:58:43.390935+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `b1b9cf0e` | `0cac9ee1` | `ab641925` | Physical Test 8B: CEO Sırları | Ram Charan Test8B | 2026-08-01T11:58:43.470675+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `89571168` | `59affb66` | `d513019a` | Physical Test 1785586247597: Outliers | Malcolm Gladwell Test1785586247597 | 2026-08-01T12:10:47.820611+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `8d6ab15d` | `10751ab5` | `99802c0e` | Physical Test 1785586247597: Thinking, Fast and Slow | Daniel Kahneman Test1785586247597 | 2026-08-01T12:10:47.876109+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `d2d06ee1` | `0e33ace2` | `c5051f42` | Physical Test 1785586247597: Bazen Olmaz | Bülent Eczacıbaşı Test1785586247597 | 2026-08-01T12:10:47.926497+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `9d932c18` | `b14122b4` | `b83741a4` | Physical Test 1785586247597: Bunu Herkes Bilir | İlber Ortaylı Test1785586247597 | 2026-08-01T12:10:47.984897+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `644eb93b` | `73f1e866` | `20db10a9` | Physical Test 1785586247597: The Personal MBA | Josh Kaufman Test1785586247597 | 2026-08-01T12:10:48.07311+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `049396a2` | `1a72e363` | `55e298c1` | Physical Test 1785586247597: Yaşar Ne Yaşar Ne Yaşamaz | Aziz Nesin Test1785586247597 | 2026-08-01T12:10:48.121001+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `1a9c01a3` | `75bead9f` | `9a29b767` | Physical Test 1785586247597: The Snowball | Alice Schroeder Test1785586247597 | 2026-08-01T12:10:48.206445+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |
| `dad17f60` | `9c8c5b56` | `cf91e120` | Physical Test 1785586247597: CEO Sırları | Ram Charan Test1785586247597 | 2026-08-01T12:10:48.29623+00:00 | Integration Test Suite (one-work-schema / physical-8book) | DELETE synthetic edition, entry, and work | LOW (Confirmed Synthetic Test Data) |

## Root Cause Analysis
1. `tests/integration/one-work-schema.test.ts` and `tests/integration/physical-8book-duplicate-test.test.ts` directly invoked `createAdminClient()` without verifying whether the target URL was production.
2. Vitest test runner commands were invoked with `-r dotenv/config` pointing to `.env.local`.

## Remediation Plan
1. Delete synthetic `user_owned_editions` associated with synthetic entries.
2. Delete synthetic `user_library_entries`.
3. Delete synthetic `edition_identifiers`.
4. Delete synthetic `books` (editions).
5. Delete synthetic `work_titles` and `work_authors`.
6. Delete synthetic `works` (only those with 0 remaining legitimate references).
7. Delete orphan synthetic authors.
8. Add a hard security guard in `src/lib/supabase/admin.ts` preventing any test run from touching `*.supabase.co` unless explicitly configured.
