# Production Baseline Regression Matrix

Canonical V1.1A baseline: `ae7e02a04e3c755ad42393648d6df0d9f2478e3e`.

This matrix freezes behavior, not implementation details. Opt-in live suites remain excluded from the default Vitest run and must never be pointed at production unless their write/cleanup scope is explicitly approved.

| Surface | Working behavior to preserve | Current protection | Risk / known gap |
|---|---|---|---|
| Library | All Books and each status render the matching cards; counts agree | `library-client-view-regression.test.tsx`; `library-status-filtering-regression.test.ts`; `library-page-pipeline.test.ts` | HIGH — component/fixture coverage; no authenticated browser boundary in the default suite |
| Library | Search, clear, status intersection and all four sorts preserve the collection | Same suites; `search-utils` coverage | HIGH — query behavior is partly simulated rather than exercised through the real server route and database |
| Library | Cards remain clickable and covers/statuses render | `library-client-view-regression.test.tsx`; styling suites | HIGH — E2E assertions are conditional and may run against the sign-in redirect |
| Library | Selection and bulk-delete confirmation remain usable | `multi-select-bulk-delete.spec.ts`; `bulk-delete-and-cover-regression.test.ts` | HIGH — E2E silently does nothing when authenticated controls are absent; destructive execution is intentionally excluded |
| Add / Barcode | Exact ISBN is retained through identification and confirmation | `barcode-parser.test.ts`; `barcode-exact-isbn-restoration.test.ts`; `barcode-cover-revised-flow.test.ts`; `add-candidate-regression.test.ts` | HIGH — default tests rely on mocks/fixtures; camera and provider boundaries are opt-in |
| Add / Cover | Captured cover and identity evidence survive candidate confirmation | `cover_three_flows_unit.test.ts`; `single-book-ingestion-remediation.test.ts`; `coverage-recovery.test.ts` | HIGH — no default real-browser upload/OCR/provider proof |
| Add / Bookshelf | Scan review, cover gate, author conflict, status and batch outcomes are preserved | `bookshelf-*.test.ts`; `five_card_preflight_audit.test.ts`; bookshelf E2E specs | HIGH — browser parity and external-provider suites are opt-in; deployed UI boundary is not proven by the default run |
| Add / Manual | Title, author, status, optional year/ISBN and cover submit through the manual path | `mobile-manual-entry.test.ts`; `canonical-persistence-contract.test.ts`; authenticated `library-lifecycle.spec.ts` | HIGH — lifecycle E2E returns early without credentials; persistence contract is mostly constructed data |
| Add / Search | Selected candidate metadata reaches confirmation and duplicate handling | `work-resolver-search-ranking.test.ts`; `golden-path-single-book.test.ts`; `add-candidate-regression.test.ts` | HIGH — no default provider-to-RPC browser journey |
| Persistence | Work/Edition identity, preferred edition, exact ISBN, author, cover, publisher and year remain canonical | `isbn-provenance-persistence.test.ts`; `work-resolver*.test.ts`; opt-in `insan-sonrasi-regression-fixture.test.ts`; migrations | CRITICAL — strongest fixture writes/cleans a live database and was correctly not run in this audit |
| Persistence | `İnsan Sonrası` remains Rosi Braidotti / Kolektif Kitap / 2014 / `9786055029272` | `add-candidate-regression.test.ts`; `library-page-pipeline.test.ts`; opt-in `insan-sonrasi-regression-fixture.test.ts` | CRITICAL — default proof is mocked; live fixture is destructive and opt-in |
| Book Detail | `added_at`, `started_at` and `read_at` retain separate meanings | `reading-lifecycle-integrity.test.ts`; `book-detail-cleanup.test.ts`; authenticated `library-lifecycle.spec.ts` | HIGH — much unit coverage reimplements the rule in helpers rather than calling actions/components |
| Sharing | Explicit book sharing does not expose the full private library | `share-ux-verification.test.ts`; `library-sharing-and-identity.test.ts`; RLS migrations | CRITICAL — policy is partly simulated; default run does not make anonymous requests against the deployed boundary |
| Sharing | Public/private library visibility and public book/library views remain governed | Same suites; `database-security.test.ts`; `production-smoke.test.ts` | CRITICAL — database/security and production smoke are opt-in; production smoke writes and is not a routine UI check |
| Global shell | Auth redirects, locale switch, header/footer and CSS load remain intact | `auth.test.tsx`; `profile.test.tsx`; `shell.test.tsx`; `smoke.spec.ts`; styling suites | MEDIUM — responsive E2E routes can validate the sign-in page instead of authenticated application screens |

## Required V1.1A gate

Every visual batch must pass the default Vitest, TypeScript, lint, production build and `git diff --check` gates. Add focused component tests for changed presentation behavior. Before release, run the authenticated production read-only gate with its dedicated account; do not weaken or replace the opt-in canonical persistence and privacy proofs.

## V1.1A Batch 1 production gate

Command: `npm run test:prod:readonly`

| Protected boundary | Production assertion |
|---|---|
| Authentication | Dedicated secret-injected account reaches the real `/library` server route; missing secrets produce an explicit non-zero `SKIPPED`, never PASS |
| Library truthfulness | Live relational status badges sum to All; rendered cards equal the active badge; a zero badge yields `status-empty`, while a positive badge can never yield empty state |
| Search and sort | A token selected from live card metadata returns only matching cards; clear restores All; all four supported sorts preserve the live entry count |
| Card and detail DOM | Real cards expose title, author, status, cover state and a navigable entry URL; the corresponding detail renders identity, lifecycle semantics, metadata and share entry points |
| Add entry points | The five ingestion routes are present; no upload, scan, provider call or add action is invoked |
| Sharing and privacy | Owner controls are present while anonymous owner routes redirect; invalid public identifiers reveal no owner controls |
| Responsive and keyboard | Library, real detail and add hub have no horizontal overflow at 1440, 768, 375 and 320 px; critical controls expose names and receive keyboard focus |
| Runtime integrity | Same-origin/Supabase failures, HTTP 5xx, Supabase data 4xx and application error boundaries fail the test instead of becoming an empty-library PASS |
| Non-destructive guarantee | Same-origin and Supabase write methods are aborted and fail the suite; status counts are compared before/after; ephemeral auth/safety state is deleted |

The workflow is manual/protected (`.github/workflows/production-readonly.yml`) and intentionally outside default CI. It never executes production write smoke tests.
