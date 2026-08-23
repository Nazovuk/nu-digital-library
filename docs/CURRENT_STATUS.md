# CURRENT STATUS — NU Digital Library

**Last Updated**: 2026-08-23
**Current Phase**: V1.3 — Product complete; maintenance / real-usage feedback
**Production Deployment**: Live on Vercel (`https://nu-digital-library.vercel.app`)  
**Canonical Product Decision**: `PRODUCT COMPLETE WITH SMALL POLISH BACKLOG`; no evidence-backed V1.4 milestone is currently justified
**Canonical Local Checkout**: `/Users/nazov1907/Developer/NU Digital Library`

## 2026-08-23 V1.3 Maintenance Transition & Release Freeze

- **Product**: `NU Digital Library V1.3`
- **Operating State**: `PRODUCT COMPLETE WITH SMALL POLISH BACKLOG — MAINTENANCE MODE`
- **Production Baseline**: the final documentation-only maintenance-transition commit created by this release freeze; its exact SHA is the canonical authority in the release record below.
- **Core Capabilities**: ingestion; Work/Edition identity; Library and deterministic discovery; Categories/Genres; Rating/Notes/Quotes; bulk organization; sharing; metadata enrichment; Insights; Health; export/import; EN/TR; responsive and accessibility foundations.
- **V1.3.2 Production Verification**: `PASS — Founder production verification`. The real shared `Thinking, Fast and Slow` Book now displays `Daniel Kahneman`. The share token is intentionally not recorded.
- **Release Freeze**: application, database, migration, RPC and RLS changes are closed. Future work is limited to bug fixes, security, compatibility, evidence-driven small UX changes and bounded maintenance.

## 2026-08-23 V1.3.2 Public Shared Book Author Restoration

- Public shared Book and public Library payloads now carry the canonical Work author names through the existing fixed-shape public RPCs, in deterministic `author_order` order.
- Root cause was an anonymous request attempting a direct `work_authors` read while that junction remains authenticated-only; the empty result was converted to `Unknown author` in the client.
- The repair does not open `work_authors` to `anon`, expose internal author IDs, widen private fields, or change title/cover/metadata behavior. A genuine authorless Work still renders the localized fallback, while RPC failures remain errors.
- Founder verified the real production shared Book after deployment: `Thinking, Fast and Slow` renders `Daniel Kahneman`; V1.3.2 production verification is `PASS`.

## 2026-08-23 V1.3 Product Completion and Maintenance Mode

- V1.3 now defines the complete approved product: safe multi-modal ingestion, Work/Edition identity, owner Library Entries, lifecycle, Smart Discovery, Categories/Genres, Rating, private Notes/Quotes, bulk organization, metadata enrichment, Insights, Health, sharing, export/import, EN/TR, responsive UI and accessibility foundations.
- AI summaries, AI recommendations, social features, reading tracking, ebook storage/reading, household/loan management, automatic background enrichment and speculative analytics are explicit non-goals, not missing V1.4 work.
- The operating mode is maintenance and real-usage feedback. New feature milestones require evidence of a recurring owner problem, material core-product impact, an existing-product gap and justified complexity.
- Current maintenance priorities are legitimate authenticated production browser qualification, production monitoring, security/dependency maintenance, provider compatibility, real owner feedback and scale profiling only when collection size or measured latency justifies it.

---

## 2026-08-22 V1.2G Safe Import & Restore

- Added a JSON-only `Profile → Your Data` import surface with 5 MiB/1,000-book limits, write-free preview, explicit confirmation, review-required visibility, sharing warning, bounded success/error states, EN/TR copy, accessible focus handling, and mobile-safe controls.
- The strict parser accepts only marker `nu-digital-library-export`, version `1`, and allowlisted V1.2F fields. It validates lifecycle dates, ISBN consistency, nested limits, safe cover URLs, and dangerous keys; malformed individual books are isolated for review while an invalid envelope/version rejects the file.
- Server actions reparse the file and confirm the signed-in user with Supabase Auth. The database independently derives `auth.uid()` and exposes authenticated-only preview/import RPCs; no client/upload owner identity, anonymous execution, or service-role browser write exists.
- Exact ISBN reuses canonical identity. No-ISBN restoration requires one normalized title/primary-author Work and an unambiguous edition. Ambiguous candidates are skipped as `review_required`; new books use the existing identified-book ingestion boundary.
- Confirmed import is one atomic transaction. Existing canonical and owner values win; only missing lifecycle/Rating data plus normalized Categories and deduplicated timestamped Notes/Quotes merge. Imported Genre names never extend canonical Genres, and exported sharing state never activates sharing or restores tokens.
- Replaying the same file is idempotent and reports `already_present`; transaction constraint failures roll back earlier batch items. Clean-reset DB qualification passes 49 V1.2G assertions and 163 combined V1.2A/B/D/E/G assertions.
- Focused frozen-scope qualification passes 33 files / 308 tests. The final local gate passes lint with 0 errors / 24 retained warnings, TypeScript, 92 deterministic Vitest files / 621 tests, and the Next.js production build.
- Production qualification remains read-only and must not confirm a real owner import. Exact-SHA CI, deployment, health/log, and browser results are recorded only when their gates complete.

---

## 2026-08-22 V1.2F Owner Library Export & Portable Backup

- Added a compact `Profile → Your Data` surface with explicit JSON and CSV downloads, responsive stacked controls, EN/TR copy, accessible busy/live/error states, and no Library-toolbar clutter.
- Added an authenticated on-request route that derives the owner exclusively from the server-confirmed Supabase session and reads through the normal RLS-aware client. It accepts no owner identity, creates no persistent artifact, uses no service role, and performs no database mutation.
- JSON uses the stable marker `nu-digital-library-export` and integer version `1`. It preserves portable bibliographic identity, preferred-edition metadata, truthful lifecycle values, nullable Rating, Category/Genre names, and complete timestamped Notes/Quotes while excluding database UUIDs, tokens, credentials, provider diagnostics, OCR payloads, and enrichment evidence.
- CSV is a UTF-8 BOM-prefixed, RFC-style quoted summary with one row per entry, semicolon-delimited Authors/Categories/Genres, and Note/Quote counts without private annotation bodies. Empty libraries remain valid in both formats.
- Export hydration avoids N+1 reads: preferred edition and Work title are loaded with the owner entries, followed by batched Author, Category, Genre, Note, Quote, and edition-identifier reads. Books are ordered by `added_at` descending with a portable bibliographic tie-breaker; annotations are chronological.
- Cover binaries are never embedded. Only credential-free HTTPS display URLs on non-private hosts survive; signed storage paths, credential-bearing URLs, placeholders, data URLs, and private/reserved hosts are omitted.
- Focused release qualification passes 32 regression files / 303 tests, including the 5-file / 21-test V1.2F contract package and the frozen Library, discovery, organization, personal, lifecycle, sharing, enrichment, ingestion, ISBN, canonical-persistence, deterministic `İnsan Sonrası`, and mutation-firewall scope. The production read-only browser harness is configured to skip safely when its owner-auth secret is unavailable.
- The final local gate passes lint with 0 errors / 24 retained warnings, TypeScript, and 89 deterministic Vitest files / 597 tests. Its production-build step was denied before compilation only by sandbox access to `.next/trace`; the unchanged build passed once with failure-specific filesystem authorization and includes the dynamic `/api/library/export` route.
- No schema, migration, export table, filesystem storage, Import/Restore path, background job, sharing change, or production-data write was introduced. Local, exact-SHA CI, deployment, health/log, and authenticated-browser evidence are recorded only by the corresponding release gates.

---

## 2026-08-22 V1.2E Bulk Library Organization & Collection Management

- Selection remains client-local and uses personal `user_library_entries.id` values. Select All selects exactly the current server-owned Smart Discovery result; changing status, search, sort, Category, Genre, Rating, Has Notes, or Has Quotes clears the selection so invisible entries cannot receive an action.
- Added a progressive Organize dialog for existing personal Categories and all four statuses. The mobile fixed action surface uses a readable count/control row plus Organize, Delete, and Cancel actions without a single overflowing toolbar; the shared Dialog supplies naming, focus trap, Escape, scroll lock, and focus restoration.
- Added one `SECURITY INVOKER` RPC for Category add/remove, status change, and confirmed personal-entry deletion. It atomically locks and validates every distinct owner entry plus Category, rejects batches outside 1–100 or any mixed/missing ownership, preserves idempotency, and returns the actual affected row count. The former direct bulk-delete path now uses the same exact-count boundary.
- Status writes touch only `status`. `started_at` is never fabricated and all historical lifecycle values are preserved. The pre-existing canonical trigger remains unchanged: moving a null-`read_at` entry to Read defaults it to the current date, matching the already-qualified single-entry status contract.
- Category/status operations are orthogonal. Rating, Notes, Quotes, Genres, enrichment evidence, ISBN/preferred-edition identity, sharing, providers, ingestion, and all canonical Work/edition rows remain outside the mutation payload. Confirmed deletion keeps the existing personal assignment/annotation cascades while preserving catalogue rows.
- Local qualification passes 24 focused application files / 259 tests; the final `verify:local` passes 84 files / 576 tests plus typecheck and production build, with lint at 0 errors / 24 retained warnings. A clean full migration reset passes, the V1.2A/B/D/E combined database package passes 114/114, V1.2E passes 38/38, and database lint has no V1.2E finding (only retained older ISBN/ingestion warnings). Migration release, commit/push, exact-SHA CI, and production deployment evidence are recorded only after those gates complete.
- No production bulk action or synthetic production row was used for qualification.

---

## 2026-08-22 V1.2D Canonical Metadata Enrichment & Genre Intelligence

- Replaced the previous `enrichBookMetadataAction` no-op success stub and candidate-selection modal with one explicit owner action under Book Detail's existing metadata disclosure. The action now reports `updated`, `no_improvements`, `unavailable`, or `error`; success is true only after an actual persisted field or Genre change.
- Reused only approved providers: Google Books, Open Library, and optional configured ISBNdb. Requests run concurrently, provider outages/rate limits are distinct from valid empty results, Open Library retrying remains bounded, and no provider payload, HTTP detail, RPC name, credential, or provenance diagnostic is exposed in the UI.
- Added field-aware merge rules. Work identity must match title and author; subtitle/real description may fill missing or known-synthetic values; publisher/year/language/cover require the exact canonical ISBN edition. Title, authors, physical ISBN, Work, preferred edition, valid/user cover, personal Categories, Rating, Notes, Quotes, lifecycle, and sharing are protected.
- Added deterministic provider-subject mapping into a compact controlled Genre vocabulary. Genres remain global Work metadata, Categories remain private entry organization, noisy/general subjects are ignored, duplicate assignments are idempotent, and V1.2C automatically receives new Genres through its existing Work/Genre query path. No AI, scraping, background crawl, bulk production enrichment, generated description, or fabricated Genre is used.
- Added private append-only `metadata_enrichment_evidence` plus one service-role-only atomic persistence RPC. The evidence table has RLS enabled, denies update/delete/truncate even to service role, and has no anon/authenticated privileges; public fixed-shape queries continue to expose approved canonical metadata/Genres while excluding evidence and all private personal fields.
- Local qualification passes 19 focused regression files / 191 tests, a clean full migration reset, 31/31 V1.2D pgTAP assertions, and database lint with no findings. The final `verify:local` gate passes with lint 0 errors / 24 retained warnings, TypeScript PASS, 82 deterministic Vitest files / 546 tests PASS, and production build PASS. Its first attempt stopped at lint only because local Supabase generated a temporary `.temp/start-secrets` bundle; stopping the isolated stack removed that bundle and the unchanged gate passed on the single failure-specific retry.
- Linked migration `20260822150044_v1_2d_metadata_enrichment.sql` was applied once; local/remote history matches and linked DB lint has no findings. Post-migration read-only production aggregates remain exactly 29 entries (7 Read / 2 Reading / 19 Want to Read / 1 To Buy), 29 preferred editions, 0 Categories/assignments, 0 Rating/Note/Quote rows, 0 Genres/Work-Genre assignments, and 0 enrichment-evidence rows. Preferred-edition metadata gaps and source counts are unchanged from the pre-migration snapshot; no book was enriched for verification.

---

## 2026-08-22 V1.2C Smart Search & Discovery

- Replaced the duplicated server/client Library filtering pipeline with a server-owned discovery result. `LibraryClientView` renders the authoritative cards and handles only URL interaction/presentation, so a client-side reconstruction can no longer silently turn a successful server result into zero cards.
- Extended deterministic free-text ranking across title, subtitle, author, exact ISBN, publisher, private Category name, and canonical Genre name. Exact ISBN and exact normalized title rank first; conservative fuzzy behavior remains suggestion-only, with Turkish/Unicode normalization preserved.
- Added compact structured filters for Category, Genre, Rating (`5`, `4plus`, `3plus`, `2plus`, `1plus`, `unrated`), `has_notes=true`, and `has_quotes=true`. All active dimensions, existing status, and free text compose with AND semantics and stable URL state.
- Added removable active-filter chips, discovery-only Clear All that preserves unrelated route state, a responsive filter disclosure with Escape/focus restoration, and a no-results Clear All action. Book Cards remain cover-first and unchanged.
- Added owner-only annotation-existence hydration through two bulk `entry_id` queries. Note/Quote bodies are not loaded into the Library and annotation-content search is intentionally deferred; public search continues using sanitized public data only.
- No schema, migration, index, provider, AI, OCR, ingestion, lifecycle, or sharing-permission change was required. Main, author, organization, annotation, and count query failures now throw into the existing safe error boundary instead of masquerading as a legitimate empty result.
- Focused Smart Search and frozen-scope regression passed 18 files / 184 tests. The final local gate passed with lint 0 errors / 28 retained warnings, TypeScript PASS, 78 deterministic Vitest files / 512 tests PASS, and production build PASS. The first gate attempt reached 512/512 tests but its build was denied only by sandbox access to `.next/trace-build`; the unchanged gate passed with authorized local build access.
- Read-only pre-release production aggregates are 29 entries (7 Read / 2 Reading / 19 Want to Read / 1 To Buy), 0 Categories, 0 Category assignments, 0 rated entries, 0 Notes, 0 Quotes, 0 Genres, and 0 Work/Genre assignments. No synthetic production data was created.

---

## 2026-08-22 V1.2B Personal Book Layer

- Added nullable 1–5 owner rating on `user_library_entries` and repeatable owner-private `library_notes` / `library_quotes` with practical text limits, timestamps, indexed newest-first lookup, composite owner consistency, and cascade only from the personal library relationship.
- Replaced direct public entry-table reads with fixed-shape `get_public_library_entries` and `get_public_shared_entry` functions. Direct entry SELECT is owner-only; public functions preserve approved shelf/book metadata while omitting rating, annotations, and annotation identifiers.
- Added authenticated server actions for rating set/change/clear and owner-scoped Note/Quote create/edit/delete. No client-provided owner identity is trusted.
- Added compact keyboard-operable Rating to My Library and a private Personal section after metadata with Notes and Quotes collapsed by default, compact zero states, explicit deletion confirmation, EN/TR parity, and narrow-screen-safe controls. Book Cards and public surfaces remain annotation-free.
- Database qualification passed after one privilege-layer correction and clean reset: V1.2A + V1.2B pgTAP 2 files / 45 tests PASS. Database lint reported only retained warnings in pre-existing ISBN/RPC functions and no V1.2B finding. Local generated types match the V1.2B schema additions.
- Focused frozen-scope regression passed 15 files / 176 tests, covering the personal layer, Library, Categories/Genres, Book Detail, public sharing, lifecycle, Add Candidate including deterministic `İnsan Sonrası`, ISBN provenance, canonical persistence, and mutation firewall.
- The single final local gate passed: lint 0 errors / 28 retained warnings; TypeScript passed; 76 deterministic Vitest files / 494 tests passed; production build completed with a fresh build ID. No Rating, Note, or Quote rows were fabricated locally or in production. Production migration, commit/push, exact-SHA CI/deployment, health/log, and authenticated browser evidence are recorded only after their respective gates complete.

---

## 2026-08-22 V1.2A Categories & Genres Architecture + UX

- Added two deliberately separate classification domains: private owner-defined `library_categories` assigned to `user_library_entries`, and canonical system-managed `genres` assigned to `works`. Category deletion cascades only through assignments; Work, edition, and library-entry identity are preserved.
- Added owner-only category creation, rename, deletion, assignment, removal, usage counts, normalized per-user uniqueness, and cross-user assignment protection. Categories are absent from public-library and public-book query/render paths.
- Added read-only canonical Genre query/display support on Book Detail and public book metadata. No genre is fabricated when a Work has none, and ordinary clients receive no Genre mutation grant.
- Added compact Category and Genre filters to the Library toolbar, removable active filters, stable UUID URL state, invalid/deleted-category cleanup, and deterministic AND composition with status, search, and sort. Book cards remain cover-first with no classification clutter.
- Added a shared accessible category manager and a compact Book Detail `My Library` category control with inline create-and-assign. Controls retain 44px targets and narrow-screen stacking.
- Extended deterministic search to title, author, ISBN, Category, and Genre without adding AI or changing ingestion.
- Added ADR-025 and corrected the database reference to reflect the existing Work/Edition model and the new privacy/identity boundary.
- Local database qualification passed after two clean resets: pgTAP 1 file / 13 tests, and database lint reported no V1.2A finding. Linked production migration `20260822125434_v1_2a_categories_genres.sql` was applied once; local and remote migration history match. Production row data was not created, modified, or deleted for feature verification.
- Focused frozen-scope regression passed 13 files / 144 tests. Final local gate passed: lint 0 errors / 28 retained warnings; TypeScript passed; 75 Vitest files / 483 tests passed; production build passed. The first gate attempts were interrupted only by a local Supabase-generated lint artefact and sandbox denial of the TypeScript cache file; cleanup and authorized retry completed without weakening checks.
- Authentication, Add Book flows, ISBN resolution, Work/Edition detection, provider ranking, OCR/barcode/bookshelf logic, duplicate semantics, canonical covers, `started_at`, `read_at`, status semantics, sharing permissions, and the production read-only harness were not changed.
- Exact-SHA CI, Vercel deployment, health, logs, and browser-qualification evidence are recorded by the release run after commit and push.

---

## 2026-08-22 V1.1A Batch 6 Profile, Public Sharing and Final Product Polish

- Reorganized Profile into user-facing identity, language/display, library sharing, account/security, and collapsed advanced-settings sections. The authenticated email wraps safely; connected provider controls remain available at `/profile/providers` without dominating normal settings.
- Made full-library privacy explicit and save-gated, with clear private/shared state, outcome-focused copy, a public-link copy action only after sharing is saved, and a distinct warning before making a public library private.
- Stopped individual-book sharing from being enabled merely by opening the Share dialog. Owners must now explicitly enable sharing; stopping a share requires a separate confirmation. Existing share actions, token URLs, permissions, and public-access rules remain unchanged.
- Unified book/library/public-page sharing around the shared accessible Dialog with labelled modal semantics, focus trap, Escape/overlay close, focus restoration, viewport-safe scrolling, exact-link copy feedback, recoverable failures, and mobile-stacked controls.
- Simplified the public library into owner/context identity, useful search/status/sort controls, a two-column mobile cover-first grid, long-title wrapping, and distinct no-shared-books versus no-results states. No authenticated Add/Edit/Delete/Select controls are rendered.
- Simplified the public book view to cover, title, author, bibliographic metadata, genuine description, shared-by context, and a conditional return to the owner's public library. Linked-edition/debug presentation and all private lifecycle/management controls are omitted.
- Added localized EN/TR Profile, sharing, public loading/error/unavailable/empty, copy-success/failure, privacy-state, and action text. Public route loading/error states now use a shared presentation contract and never expose raw service errors.
- Added 15 real-component Batch 6 regressions covering Profile hierarchy, saved visibility changes, copy feedback, advanced-provider reachability, explicit book-share enable/disable, confirmation, Escape/focus restoration, public library identity/cards/empty/no-results isolation, public book metadata/description/privacy, dictionary parity, and mobile/dialog layout contracts.
- Focused frozen-scope regression passed 13 files / 142 tests, including Batches 3–5, UI foundation, sharing, lifecycle, canonical persistence, ingestion candidate preservation, i18n, and the production mutation firewall.
- Final local gate passed after correcting one locale type narrowing and one stale test assertion: lint 0 errors / 28 pre-existing or intentionally retained warnings; TypeScript passed; 74 Vitest files / 470 tests passed; production build passed. Touched dynamic avatar/cover images remain native `<img>` because broadening remote-image configuration was outside this presentation batch.
- Exact-SHA CI and deployment evidence are recorded by the release run after commit and push.
- Supabase schema, migrations, RLS, RPCs, auth semantics, user identity, Work/Edition/ISBN architecture, provider ranking, OCR/barcode/bookshelf matching, library queries, sharing permission/token semantics, and production data were not changed.

---

## 2026-08-22 V1.1A Batch 5 Add Book UX and Bookshelf Review

- Reorganized Add Book into two clear primary methods (Barcode and Bookshelf) plus Search, Cover, and Manual fallbacks; all five routes and their existing ingestion semantics remain available.
- Simplified Barcode and Cover capture language, added truthful recovery choices, preserved scanned ISBN context through review, and made loading/errors accessible without exposing resolver, provider, or OCR internals.
- Made Search results cover-first and removed provider/confidence presentation while retaining existing grouping and result ranking. Candidate confirmation now prioritizes cover, title, author, publisher/year, exact ISBN, reading status, and explicit add action.
- Replaced technical duplicate wording with user-facing same-book/another-edition choices and migrated the dialog to the shared accessible Dialog primitive. Manual entry now groups required identity and optional bibliographic details with associated labels and mobile-safe actions.
- Reduced Bookshelf normal presentation to photo, scan choice, review state, issue resolution, and selected-book confirmation. Developer diagnostics remain available only in development; OCR percentages, provenance, model/provider names, payloads, and pipeline summaries are absent from production presentation.
- Added English and Turkish copy for all new presentation states, practical 44px controls, mobile-first grids/actions, break-safe long titles/ISBNs, named controls, live loading announcements, and accessible dialog focus/Escape behavior.
- Added 16 real-component UI tests covering all requested Add routes, found/unresolved states, candidate truth, duplicate decisions, Bookshelf review/add controls, loading, accessibility, and narrow-width structure. Focused frozen-scope regression passed 16 files / 114 tests; i18n/foundation passed 9/9; mutation firewall passed 10/10.
- Final local gate passed: lint 0 errors / 32 warnings; TypeScript passed; 73 Vitest files / 455 tests passed; production build passed. The opt-in live `İnsan Sonrası` fixture was not run because it contains production-write paths; its deterministic candidate regression passed.
- Database, schema, migrations, RLS, RPC, auth, queries, persistence actions, Work/Edition and ISBN resolution, provider ranking/adapters, OCR/barcode algorithms, bookshelf matching/scoring, duplicate/cover safety, sharing, and production data were not changed.

---

## 2026-08-22 V1.1A Batch 4 Book Detail Information Architecture

- Reorganized the owner Book Detail page into a book-identity hero, My Library relationship panel, compact Book Information definition list, legitimate-description reading section, collapsed editions/additional-metadata disclosure, distinct Sharing section, and separated Advanced/remove area.
- Preserved status transitions and lifecycle semantics exactly: Want to Read and To Buy use `added_at`, Reading uses editable `started_at`, and Read uses editable `read_at`. Narrow date editors stack input, Save, and Cancel controls without fixed-width overflow.
- Moved linked editions and the existing metadata-enrichment action behind an accessible disclosure that is collapsed by default. Sharing still uses the existing permission action and shared Dialog; removal keeps its existing confirmation and persistence path.
- Added English and Turkish labels for the new hierarchy, lifecycle copy, missing-cover/author fallbacks, metadata-action states, and start-date feedback. No Rating, Notes, or Quotes placeholder or fake persistence was introduced.
- Added 16 real-component tests covering hero identity, missing subtitle, all four lifecycle sources, both date-update actions, metadata presence/absence, genuine descriptions, disclosure behavior, sharing, destructive separation, and narrow-layout structure.
- Focused regression: 8 files / 104 tests passed, covering Book Detail, Library/card polish, lifecycle separation, canonical persistence, ISBN provenance, sharing, and identity. The opt-in live `İnsan Sonrası` integration fixture was not run because it contains production-write paths; the deterministic Batch 4 fixture retains its canonical ISBN, author, publisher, year, and cover.
- Final local gate passed after one sandbox-permission retry: lint 0 errors / 36 existing warnings; TypeScript passed; 72 Vitest files / 439 tests passed; production build passed. `git diff --check` is recorded at commit time.
- Database, schema, migrations, RLS, RPC, auth, queries, ingestion, ISBN/Work/Edition resolution, lifecycle semantics, sharing permissions, and production data were not changed.

---

## 2026-08-22 CI-2 Runner Cost Governance

- Added a compact repository-level CI cost and push discipline to `AGENTS.md`: local feedback first, one final local gate, one logical commit/push, exact-SHA CI waiting, failed-job-only transient retries, and explicit prohibition of no-op retriggering or safety weakening.
- Added `docs/CI_OPERATING_POLICY.md` defining Tier A local verification, Tier B GitHub release confirmation, Tier C manual production qualification, failure-specific handling, and runner-cost anti-patterns.
- Added `npm run verify:local` to run the existing lint, typecheck, deterministic Vitest (maximum four workers, no file parallelism), and production build gates in one operator-safe command.
- Audited both workflows and the latest 30 Actions runs. CI-1 protections are active at `50ee140a308d93560924355dd1fc42bc6ea9b276`: Markdown-only skipping, read-only permissions, same-workflow/ref cancellation, npm caching, one dependency install, no ordinary-CI browser install, and bounded timeouts. The authenticated production browser workflow remains manual.
- No further workflow optimization was justified: explicit lint/typecheck/test/build gates remain separate, root npm cache discovery is already correct, pull-request checks do not duplicate branch-push CI for feature branches, and fragile path sharding was intentionally rejected.
- Local gate passed once: lint completed with 0 errors and 36 pre-existing warnings; TypeScript passed; 71 Vitest files / 423 tests passed; production build passed. `git diff --check` and final scope verification are recorded at commit time.
- No product, application, database, Supabase, migration, auth, UI, ingestion, sharing, production data, or manual production qualification behavior changed.

---

## 2026-08-22 V1.1A Batch 3 Library Browsing and Mobile Selection

- Reorganized the authenticated Library into a page-identity row, compact horizontally scrollable status navigation, and a search-dominant utility toolbar that stacks safely at narrow mobile widths.
- Moved Share Library out of the page-identity row, preserved every status/count/search/sort/share/Add Book path, and kept the existing four sort values unchanged.
- Refined BookCard into a quieter cover-first semantic surface. Default visible identity is cover, title, author and centralized status tone; observability attributes used by the read-only harness remain intact.
- Kept multi-select, Select All, Clear, Cancel and bulk-delete confirmation behavior. Bulk controls and card checkmarks are hidden by default; Delete appears only after selection, selected count is announced, and the mobile action bar honors the bottom safe area.
- Distinguished a genuinely empty library from search/filter no-results; only the genuinely empty state offers Add Book.
- Added 10 real-component regression tests for toolbar structure, status semantics, hidden bulk controls, selected count, card identity/status, empty-state distinction, narrow-layout classes, retained controls/sorts and forbidden visible metadata.
- Product behavior, queries, database, Supabase schema, migrations, RLS, RPCs, auth, ingestion, lifecycle, sharing permissions and public-library behavior are unchanged.
- Local gate: 71 Vitest files / 423 tests passed; TypeScript passed; lint passed with 0 errors and 36 pre-existing warnings; production build passed; `git diff --check` passed; Batch 1 mutation firewall passed 10/10.
- Production read-only credentials were not configured. The harness returned exit `2` with `SKIPPED — required secret unavailable`; no production mutation test ran and no PASS is claimed.
- UI commit `4a2b098ad4f127d6a8b64e4ad99b6325640f4450` deployed to Vercel production as `dpl_CtYSpyDmPRmwMhA16dDcxb1cb8ko` with exact matching Git SHA; production health reports `healthy` and database `connected`.
- GitHub Actions run `32567477995` did not start any workflow step because account payment/spending-limit policy prevented runner allocation. This is an external billing blocker, not a test failure; CI SUCCESS remains unmet.
- Authenticated multi-viewport inspection remains `BLOCKED — admin-enforced browser security policy`; no visual PASS is claimed.

---

## 2026-08-22 V1.1A Batch 2 Design Tokens, Shell and Accessibility

- Added a semantic dark slate/amber token layer for surfaces, text, borders, actions, focus, spacing, radii, shadows and the four reading-status tones.
- Standardized Button, Card and Badge primitives; primary actions now use the product amber identity and default controls meet a 44px touch target.
- Hardened the authenticated header for 320px layouts, added nested-route `aria-current` semantics and accessible names for icon/compact controls.
- Added a reusable accessible Dialog primitive and migrated Share Library to it without changing sharing behavior.
- Centralized status presentation across BookCard, StatusSelector, StatusFilter and candidate confirmation while preserving visible text labels.
- Product behavior, routing, persistence, Supabase, queries, migrations, RLS, RPCs and ingestion contracts are unchanged.
- Local gate: 70 Vitest files / 413 tests passed; TypeScript passed; lint passed with 0 errors and 36 pre-existing warnings; clean production build passed; `git diff --check` passed; Batch 1 mutation firewall passed 10/10.
- Production read-only credentials were not configured. The harness returned exit `2` with `SKIPPED — required secret unavailable`; no production mutation test ran and no PASS is claimed.
- Exact-SHA deployment, authenticated viewport and production health evidence are reported by the release run after the commit rather than hard-coded into this living status file.

---

## 2026-08-22 V1.1A Baseline Lock and UX Audit

- `main`, local `HEAD`, `origin/main`, and GitHub `main` all resolve to `ae7e02a04e3c755ad42393648d6df0d9f2478e3e`.
- Production behavior is frozen in `docs/BASELINE_REGRESSION_MATRIX.md`, including boundaries where tests simulate behavior or require opt-in live credentials.
- No visual implementation, schema/RPC/query change, production write, deployment, commit, or push was performed.
- Default verification: 68 test files / 398 tests passed; TypeScript passed; lint passed with 36 warnings; production build passed with the Next.js middleware deprecation warning.
- Interactive production viewport inspection was blocked by the browser's admin-enforced security check. Desktop findings additionally use the supplied production screenshot; responsive findings are code/test-backed and require a later authenticated visual pass.

## 2026-08-22 V1.1A Batch 1 Read-Only Production Harness

- Added a dedicated Playwright configuration and manual GitHub Actions workflow locked to `https://nu-digital-library.vercel.app`.
- Authentication uses only `PROD_READONLY_EMAIL` and `PROD_READONLY_PASSWORD`; absent secrets return non-zero `SKIPPED — required secret unavailable` and cannot be reported as PASS.
- Added a mutation firewall, runtime failure monitor, before/after relational count snapshot, ephemeral gitignored storage state, and production UI coverage for library counts/cards, filters, search, sort, detail, add entry points, sharing/privacy, responsive layouts and keyboard access.
- Added nonvisual DOM observability attributes/test IDs only; no product behavior, query, schema, RLS, RPC, ingestion or visual design change was made.
- Local verification: focused mutation-firewall unit suite 10/10 passed; full default Vitest 69 files / 408 tests passed; TypeScript passed; lint passed with 0 errors and 36 pre-existing warnings; production build passed; 18 Playwright tests were discovered; `git diff --check` passed.
- Authenticated production execution remains pending until the dedicated secrets are securely configured. The runner was verified to exit `2` with `SKIPPED — required secret unavailable`; no production mutation test was run.

---

## 2026-08-21 P0 Library Listing Recovery

- **Proven defect boundary**: production contains the expected status distribution, but the listing select fails with PostgreSQL `42703` because remote `user_library_entries` does not yet have `started_at`. `getUserLibraryEntries()` converted that error to `[]`, so the separate count query still rendered badges while the card collection became empty.
- **Minimal code repair**: `getUserLibraryEntries()` now throws structured query failures instead of presenting database errors as a legitimate empty library. Component-level coverage renders 29 real `BookCard` components and verifies 7 / 2 / 19 / 1 status subsets, `insan` search, clear-search, all sorts, and nullable `started_at` membership.
- **Migration state**: `20260821010000_add_started_at_to_user_library_entries.sql` and `20260821000000_cleanup_synthetic_descriptions.sql` are applied in production. Cleanup preflight found 0 matching synthetic descriptions, so no book row changed; the RPC now rejects synthetic fallback descriptions on future writes.
- **RPC permission hardening**: post-migration verification found a pre-existing explicit `anon` EXECUTE grant outside `PUBLIC` privileges. Forward migration `20260821224038_revoke_anon_identified_book_rpc.sql` removed it while preserving authenticated access. Production verification reports `anon_can_execute=false`, `authenticated_can_execute=true`, fixed `search_path`, and no remaining matching anonymous SECURITY DEFINER advisor warning for this RPC.
- **Production data incident**: the repository's pre-existing `production-smoke.test.ts` cleanup matched the real `İnsan Sonrası` work and deleted its owner entry while the required full test command was being audited. Read-only verification immediately afterward showed 28 entries (7 Read / 2 Reading / 18 Want to Read / 1 To Buy), no unrelated test rows, and no remaining ISBN `9786055029272` entry. The owner elected to add this book manually; no restoration write was performed by the recovery session.
- **Test safety repair**: live database read/write suites, external-network/OCR suites, and browser parity suites are opt-in. Default Vitest workers receive an empty service-role key, preventing cross-file environment leakage and production writes. The deterministic default suite passes 68 files / 398 tests.
- **Local verification**: focused P0 tests 4/4 passed; default full Vitest 398/398 passed; `npx tsc --noEmit` passed; `npm run lint` completed with 0 errors and 36 pre-existing warnings; clean `npm run build` passed.
- **Production verification**: authenticated Brave browser verification shows 28 rendered cards and no empty state. Status routes render 28 / 7 / 2 / 18 / 1 cards; empty and whitespace searches restore 28; `sapiens` returns only `Sapiens`; added-date, title, publication-year, and author sorts each retain 28 cards. The `insan` search remains legitimately empty until the owner manually re-adds the deleted book.
- **Release state**: the schema repair and Library grid recovery are live. Repair commit `807655e2bbf53fe966ede47b167bfd4d131f80db` is on `origin/main`; exact-SHA GitHub Actions run `32532293700` passed, and Vercel deployment `dpl_GhKEki8u3snNhUNTutsmVT1cFGpy` is `READY` / `PROMOTED` on production with the same Git SHA.

---

## Completed Work & Verification

1. **P0 Library Status Filter & Search Resolution**:
   - **Root Cause Traced**: In `getUserLibraryEntries` (`src/lib/queries/library.ts`), a database-level search clause attempting `.or(..., { foreignTable: 'work' })` caused PostgREST schema cache relationship errors (`Could not find a relationship between 'user_library_entries' and 'work'`), returning empty arrays whenever a search query or URL parameter `q` was active during status filtering. Additionally, dynamic route rendering was enforced with `export const dynamic = 'force-dynamic'` on `/library` to prevent static edge-caching of authenticated library state.
   - **Unified Search In-Memory Filtering**: Routed search filtering in `getUserLibraryEntries` through `filterAndRankLibraryEntries`, eliminating foreign table schema errors and aligning server and client search behavior.
   - **Permanent Regression Suite**: Created `tests/unit/library-status-filtering-regression.test.ts` (15 tests) verifying that the exact production distribution (29 All / 7 Read / 2 Reading / 19 Want to Read / 1 To Buy) renders 19 cards under Want to Read and composes cleanly with search.

2. **Reading Start Date Lifecycle Separation (`started_at` vs `read_at`)**:
   - **Semantic Disambiguation**: Enforced strict separation between reading start date (`started_at`) and reading completion date (`read_at`). Prevented semantic overload and state corruption during transitions between `Reading` and `Read`.
   - **Database Forward Migration**: Created migration `20260821010000_add_started_at_to_user_library_entries.sql` adding `started_at DATE` to `public.user_library_entries` without mutating historical completion dates.
   - **Dedicated Server Action & Queries**: Added `updateEntryStartDate(entryId, startedAt)` in `src/lib/actions/library.ts`, updated queries in `src/lib/queries/library.ts`, and updated `src/types/database.ts`.
   - **Book Detail Presentation**: Separated state in `BookDetailClient` (`src/components/library/book-detail-client.tsx`) allowing independent editing of start date (`Reading`) and read date (`Read`).
   - **Integrity Test Suite**: Added `tests/unit/reading-lifecycle-integrity.test.ts` (12 tests) verifying full lifecycle transition matrix.

2. **P0 Ingestion Audit & Genuine Description Contract Enforcement**:
   - **Root Cause Traced & Repaired**: Traced origin of synthetic bibliographic string `İnsan Sonrası - Rosi Braidotti (Kolektif Kitap, 2014)`. It originated from historical test/smoke scripts passing synthetic `p_description: 'Title - Author (Publisher, Year)'` during database contract testing, which remained in `public.books` because `add_identified_book_to_library` used `description = COALESCE(v_description, description)` when external providers like Open Library returned `null`.
   - **Deterministic Sanitization & Filtering**: Added `isGenuineDescription` and updated `sanitizeDescription` in `src/lib/services/books/normalization.ts` to reject synthetic bibliographic summary patterns (`Title - Author (Publisher, Year)`, `Title by Author`, fallback labels `N/A`/`No description`).
   - **Internal Provider Guard**: Updated `internalProvider` (`src/lib/services/books/internal-provider.ts`) to sanitize descriptions read from `books.description` before candidate assembly.
   - **UI & Presentation Contract Guard**: Updated `BookDetailClient` (`src/components/library/book-detail-client.tsx`), `PublicBookClient` (`src/components/library/public-book-client.tsx`), and `BookCandidateConfirmation` (`src/components/library/book-confirmation.tsx`) with `{book.description && isGenuineDescription(book.description) && (...)` so synthetic summaries are never displayed.
   - **Database Forward Migration**: Created `supabase/migrations/20260821000000_cleanup_synthetic_descriptions.sql` deterministically setting `description = NULL` for synthetic patterns in `books` and guarding `add_identified_book_to_library` stored procedure against pseudo-description persistence.
   - **Full Ingestion Matrix Audit**: Audited all 6 routes (Direct Barcode, Barcode->Cover Fallback, Standalone Cover, Title/Author Search, Bookshelf Scan, Manual Add) confirming title, author, ISBN, publisher, year, language, cover, and description propagation adhere to canonical contracts with zero regressions.

2. **P0 Broken Cover Rendering & Persistence Repair**:
   - **Root Cause 1 (PostgreSQL RPC Cover Update Ordering)**: In `add_identified_book_to_library` stored procedure, `cover_url = COALESCE(cover_url, v_cover_url)`. When an edition row already existed in `books` (e.g. from prior runs or test records with broken/placeholder covers), `COALESCE(cover_url, ...)` evaluated the existing column first, discarding the valid new cover (`v_cover_url`) provided by the candidate resolver or user. Fixed to `cover_url = CASE WHEN v_cover_url IS NOT NULL AND v_cover_url <> '' THEN v_cover_url ELSE cover_url END`.
   - **Root Cause 2 (Bogus Domain `images.openlibrary.org` Normalization)**: `images.openlibrary.org` is a non-existent DNS host (returns `ENOTFOUND` / code 6). Open Library's canonical image host is `covers.openlibrary.org`. Added normalization in `normalizeCoverUrl` (`src/lib/services/books/ssrf-guard.ts`) to automatically rewrite `images.openlibrary.org` to `covers.openlibrary.org`, removed `images.openlibrary.org` from `ALLOWED_DOMAINS`, and updated `isValidLibraryCoverUrl` in `src/lib/services/bookshelf/cover-gate.ts` to reject un-normalized bogus domains.
   - **Root Cause 3 (Database Schema & Production Row Migration)**: Created migration `20260816000000_fix_cover_url_update_and_normalization.sql` to rewrite legacy `images.openlibrary.org` cover URLs to `covers.openlibrary.org` across `books` and repair `9786055029272` to `https://covers.openlibrary.org/b/id/12130524-L.jpg`. Pushed to remote production database via `npx supabase db push --linked`.
   - **Root Cause 4 (Test Fixture Hygiene)**: Updated `tests/integration/db-contract.test.ts`, `tests/integration/production-smoke.test.ts`, and `tests/unit/add-candidate-regression.test.ts` to use canonical `covers.openlibrary.org` URLs.
   - **End-to-End Test Suite Verification**: Added live HTTP image resource header assertions in `tests/integration/insan-sonrasi-regression-fixture.test.ts` confirming cover returns `content-type: image/jpeg` HTTP 200. All 58 unit test files (339 tests) and core integration test files pass 100%.

2. **P0 Candidate Resolution & Author/Cover Pipeline Recovery**:
   - **Root Cause 1 (Author Breakdown)**: In `src/lib/services/books/internal-provider.ts`, `internalProvider.lookupByIsbn` and `searchByTitleAuthor` queried `book_authors` by `book_id`. In the single Work architecture (`20260801000000_one_work_architecture.sql`), authors are associated with Works in `work_authors` by `work_id`. Because `book_authors` was empty on local database records, `internalProvider` returned `authors: ['Unknown Author']`.
   - **Root Cause 2 (Cover Fallback Breakdown)**: In `src/lib/services/books/internal-provider.ts` and `src/lib/services/books/provider.ts`, matching an existing local database record returned `books.cover_url`. If that saved `cover_url` was missing or invalid, `internalProvider` returned that invalid cover without checking `isValidLibraryCoverUrl` and without enriching from live external providers (`https://covers.openlibrary.org/b/id/12130524-L.jpg`).
   - **Root Cause 3 (`isAllowedCoverUrl` Boolean Evaluation Bug)**: In `src/lib/actions/library.ts` line 427, `isAllowedCoverUrl(normalized)` returns an object `{ valid: boolean }`. Non-null objects evaluate to truthy in JavaScript boolean checks even when `valid` is `false`. Fixed to check `isAllowedCoverUrl(normalized).valid`.
   - **Surgical Implementation & Fix**:
     - Updated `internalProvider` in [`src/lib/services/books/internal-provider.ts`](file:///Users/nazov1907/Documents/NU%20Digital%20Library/src/lib/services/books/internal-provider.ts) to query `work_authors` by `work_id` first (falling back to `book_authors`), restoring `'Rosi Braidotti'` as author.
     - Updated `lookupBookByIsbn` in [`src/lib/services/books/provider.ts`](file:///Users/nazov1907/Documents/NU%20Digital%20Library/src/lib/services/books/provider.ts) to evaluate `internalTop` completeness (`internalHasAuthor` and `internalHasValidCover`). If incomplete, it queries live external providers to enrich `authors`, `coverUrl`, `publisher`, and `publicationYear`.
     - Fixed `isAllowedCoverUrl(normalized).valid` check in [`src/lib/actions/library.ts`](file:///Users/nazov1907/Documents/NU%20Digital%20Library/src/lib/actions/library.ts).
   - **P0 Permanent Regression Fixture**: Created [`tests/integration/insan-sonrasi-regression-fixture.test.ts`](file:///Users/nazov1907/Documents/NU%20Digital%20Library/tests/integration/insan-sonrasi-regression-fixture.test.ts) verifying exact candidate resolution, confirmation card payload, and live authenticated Supabase RPC persistence for physical ISBN **İnsan Sonrası (Rosi Braidotti, 2014, Kolektif Kitap, 9786055029272)** and search candidate **War Horse (Michael Morpurgo)**.

2. **P0 Production Database Contract Resolution — Title Normalization Dependency**:
   - **Root Cause Identified & Repaired**: Identified missing database reference `public.normalize_title_for_matching(text)` introduced in migration `20260808100000_fix_isbn_provenance_and_preferred_edition.sql` calling an uncreated function name instead of canonical `public.normalize_title_text(p_text TEXT)`.
   - **Forward Migration Deployed**: Created migration `20260809000000_fix_add_identified_book_title_normalization.sql` updating `add_identified_book_to_library` to call `normalize_title_text(v_title)` and creating an alias wrapper `public.normalize_title_for_matching(p_text TEXT)` in PostgreSQL. Applied to remote Supabase production DB via `npx supabase db push --linked`.
   - **Database Contract Integration Test Suite**: Created [`tests/integration/db-contract.test.ts`](file:///Users/nazov1907/Documents/NU%20Digital%20Library/tests/integration/db-contract.test.ts) verifying existence of `normalize_title_text`, `normalize_author_name`, `get_canonical_isbn13`, `clean_isbn`, `add_identified_book_to_library`, `resolve_and_process_library_candidate`, and `add_manual_book_to_library`.
   - **Real Production Write Smoke Test**: Created [`tests/integration/production-smoke.test.ts`](file:///Users/nazov1907/Documents/NU%20Digital%20Library/tests/integration/production-smoke.test.ts) executing real authenticated Supabase RPC writes for physical candidates **İnsan Sonrası (Rosi Braidotti, 2014, Kolektif Kitap, 9786055029272)** and **War Horse (Michael Morpurgo, 1982, Scholastic, 9780439796644)**. Verified persisted `works`, `books`, `authors`, `work_authors`, `user_library_entries`, `preferred_edition_id`, ISBN-13, and cover URL.

2. **Candidate Add Persistence Payload Alignment**:
   - **Root Cause Identified & Fixed**: Resolved candidate payload structural mismatch in `addIdentifiedBookAction` where `selection.candidate` was omitted by `BookCandidateConfirmation` UI (`handleConfirmAdd`), causing `if (!cand || !cand.title)` to throw `"Invalid candidate selection."` for valid resolved physical candidates.
   - **Multi-Source Payload Resolution**: Updated `addIdentifiedBookAction` to extract candidate details (`title`, `authorName`, `coverUrl`, `status`, `selectedIsbn`, `provider`, `providerId`) from EITHER `selection.overrideTitle` / `selection.overrideAuthor` / `selection.candidateCoverUrl` / `selection.selectedIsbn` OR `selection.candidate`.
   - **Bookshelf Candidate Payload Alignment**: Updated `batchAddBookshelfBooksAction` to include `primaryIsbn: isbn`, `publisher`, `language`, `provider`, `providerRecordId` in `candidatePayload` for PostgreSQL RPC `resolve_and_process_library_candidate`.
   - **P0 Regression Test Matrix**: Added `tests/unit/add-candidate-regression.test.ts` covering 7 candidate test scenarios (Direct Barcode, Barcode->Cover Fallback, Standalone Cover, Search Selected Result, İnsan Sonrası Physical Candidate, War Horse Search Candidate, Malformed Candidate Rejection). All 7 tests pass 100%.

2. **Canonical Persistence & Book Detail Contract Lock**:
   - Single canonical persistence contract across all 6 ingestion entry points (Direct Barcode, Barcode->Cover Fallback, Standalone Cover, Title/Author Search, Bookshelf Scan, Manual Add).
   - Scanned physical ISBN identity preserved as primary physical evidence (immutable precedence: barcode scan > exact ISBN match > confirmed user selection > edition provider > cover/Gemini > work title/author > guesses).
   - Preferred edition pointer (`preferred_edition_id`) set to the edition carrying the physical scanned ISBN when an ISBN edition exists for the Work in the user's library.
   - Zero fake metadata values ("N/A", fake years, fake publishers).
   - Post-add query completeness assertion: After inserting/updating an entry via any flow, fetching `getLibraryEntryDetail(entryId, userId)` returns a query-complete `LibraryEntryWithBook` structure containing non-null entry, work, preferred edition, author relation, status, and `added_at`.

2. **Standardized Book Detail Layout Contract**:
   - Standardized 9-section layout structure across owner `/library/[id]` and public shared book view `/b/[shareToken]`:
     1. Header/Actions (Back link, direct Share modal)
     2. Primary Identity (Cover, Title, Subtitle if present, Author(s))
     3. Reading Status Selector (Want to Read, Reading, Read, To Buy)
     4. Status-specific Lifecycle Card (Added to Library / Started Reading / Read on / Added to Buy List)
     5. Core Edition Metadata Card (Publisher, Year, Language, ISBN; no "N/A" values)
     6. Alternative Editions & Languages (Deduplicated by ISBN and composite key; hidden if 0 distinct alternatives)
     7. Description (Rendered only when present)
     8. Metadata Action ("Find Cover & Metadata" / "Find Missing Metadata" / subtle "Improve Metadata")
     9. Remove from Library (Destructive action)

3. **Phase 5 Legacy Data Audit**:
   - Audited all 28 production library entries and classified them into Phase 5 categories:
     - Category A (Complete): 4 entries
     - Category B (Safely Repairable from DB): 0 entries
     - Category C (Safely Enrichable via Exact ISBN): 0 entries
     - Category D (Incomplete, Intentionally Left As-Is): 24 entries (Added via initial cover/bookshelf scan or manual text search without an ISBN. Intentionally left as-is per Non-Negotiable Invariant 4 against inventing metadata).
     - Category E (Conflicting Evidence): 0 entries

4. **Automated & Production Verification**:
   - Unit test suite: 18/18 passing test files (145/145 passing unit tests), including `tests/unit/canonical-persistence-contract.test.ts` (14/14 tests) and `tests/unit/phase5-legacy-audit.test.ts`.
   - TypeScript compiler check (`npx tsc --noEmit`): Passed with 0 errors.
   - ESLint check (`npm run lint`): Passed with 0 errors.
   - Next.js Production Build (`npm run build`): Compiled successfully in 11.2s.
   - GitHub Actions CI run `31279786884`: SUCCESS in 6m 35s.
   - Production Vercel Deployment: Ready (`https://nu-digital-library.vercel.app`).
   - Production Health Endpoint (`/api/health`): HTTP 200 OK (`status: healthy`, `database: connected`, `environment: production`).

---

## Technical Debt & Feature History (Historical / Superseded)

The entries below record earlier implementation history and are not current product requirements. Current scope is defined by `docs/PRODUCT.md` and `docs/ROADMAP.md`.

- **Phase 4 — Scan, Identify and Automatically Add Books**: Optimized & Production Hardened.
  - **Single-Book Ingestion Remediation**:
    - **Real Server-Side Cover Image Analysis**: Implemented server-side vision model analysis (`analyzeSingleCoverPhotoAction`) passing raw cover image bytes directly to connected vision adapters without manufacturing synthetic ISBNs.
    - **Deterministically Reconciled Cover Evidence Hierarchy**: Enforced precedence hierarchy: `User Correction > High-Confidence Visual Analysis (>= 70%) > Tokens Shared by Visual & OCR > Cleaned OCR Alone`.
    - **Candidate ISBN Immutability**: Fixed `resolveBarcodeEditionContext` to preserve unmutated provider candidate ISBNs (`isbn13`), forwarding scanned physical edition ISBNs (`scannedIsbn13`) separately for persistence override.
    - **100% Generic Work Resolution & Ranking**: Removed all hardcoded title alias maps (`nineteen eighty-four => 1984`) and named author penalties (`robert icke`/`duncan macmillan`), establishing generic title normalization, author token matching, and generic derivative classification (penalizing stage plays, graphic novels, and study guides).
  - **Bookshelf Scan Multi-Book Ingestion**: Implemented Bookshelf Scan (`/library/add/bookshelf`) featuring photography guidance, client-side canvas preparation (max 1920px, EXIF orientation correction), vertical edge projection spine bounding box segmentation (5–20 regions), multi-orientation OCR (0°, 90° CW, 270° CW) for vertical book spines, candidate scoring engine (0–100) with severe author-conflict rejection penalties, compact review grid with inline metadata editing, duplicate detection against existing library entries and same-session spines, local storage session persistence/recovery (`nu_bookshelf_scan_session`), and batch insertion server action (`batchAddBookshelfBooksAction`) with status preservation (`read`, `reading`, `want_to_read`, `to_buy`) and internal catalogue learning.
  - **Provider Truthfulness & Integrity Corrections**: Updated `lookupBookByIsbn` to return `[]` (`unresolved_external`) when live providers contain no reliable record (e.g. `9786056492556`), forbidding synthetic/mock provider claims and preserving provider match metadata across all candidates.
  - **Remote Supabase `to_buy` Enum Migration Pushed**: Executed `npx supabase db push --linked` applying migration `20260727000002_add_to_buy_status.sql` onto remote Supabase PostgreSQL DB, resolving database enum rejection.
  - **Authoritative Single-Source Search Architecture**: Removed server-side `ilike` title filter in `getUserLibraryEntries`. The client receives the complete library dataset for the active status scope and performs diacritic-tolerant fuzzy search and "Did you mean?" suggestions over full author and title vocabulary.
  - **Mobile Safari & Installed PWA Manual Entry Reliability**: Added `<Suspense>` boundary around `AddBookForm` on `/library/add/manual`, configured `serverActions: { bodySizeLimit: '10mb' }` in `next.config.ts`, added client-side image preprocessing (downscaling iPhone camera photos to max 1200px JPEG <300KB, correcting EXIF orientation, releasing canvas object URLs, and rejecting raw HEIC inputs with safe localized messages), created `AppRouteError` boundary trapping unhandled RSC render errors, and added PWA stale-chunk auto-recovery.
  - **Adaptive Dual-Engine Barcode Scanner & Hardware Controls**: Integrated Web Native `BarcodeDetector` API fast-path running concurrently with `@zxing/browser` fallback, logging structured diagnostic timings (`cameraStartRequestedAt`, `videoMetadataReadyAt`, `firstDecodeAttemptAt`, `successfulDecodeAt`). Added hardware capability detection for Flash/Torch toggle and Zoom slider controls. Redesigned wide Reticle frame (90% viewport width, EAN landscape ratio) and added adaptive timed guidance toasts. Ignored 5-digit EAN-5 price supplements without stopping the scan loop.
  - **Provider Cascade & Preserved ISBN Learning**: Provider hierarchy checks Internal Catalogue -> Google Books -> Open Library -> ISBNdb -> OCR -> User Confirmation. Preserved scanned ISBNs across `Scan Cover` and `Add with this ISBN` flows so that newly added books persist `primary_isbn` to Supabase, enabling 100% fast local catalogue resolution on subsequent scans.
  - **Free-First & BYOP AI Provider Architecture**: Implemented a multi-provider capability layer allowing users to connect their own OpenAI, Gemini, Anthropic, or custom OpenAI-compatible API keys securely (`/profile/providers`). Enforced fail-closed AES-256-GCM encryption using dedicated `PROVIDER_ENCRYPTION_KEY` & `PROVIDER_ENCRYPTION_KEY_VERSION` secrets (no Supabase service-role fallback). Hardened SSRF guard with HTTPS default, private IP range blocking, loopback rejection, and DNS pre-resolution. Implemented staged Bookshelf Scan ("Quick Scan" 100% free baseline + "Enhanced Scan" connected AI for unresolved spines). Enforced strict edition safety (`connected_ai_suggestion` provenance label only) and non-sensitive operational usage audit logging.

---

## Current Maintenance Priorities

1. Recover legitimate authenticated production browser qualification.
2. Monitor production health and provider compatibility.
3. Apply security and dependency maintenance.
4. Collect real owner feedback.
5. Profile Library scale only when real collection size or measured latency justifies it.

No V1.4 feature roadmap is currently approved.

## 2026-08-23 V1.3A.1 Filter Popover + Insights Refinement

- Refined owner Library filters into a compact anchored dialog on desktop/tablet and a narrow-screen fixed bottom-safe presentation. The trigger exposes `aria-expanded`, `aria-haspopup="dialog"`, active-filter count/emphasis, outside-click dismissal, Escape dismissal, focus restoration, and first-control focus without changing URL parameters or AND semantics.
- Kept Search, Sort, Select, status navigation, chips, Manage Categories, card/grid, selection, sharing, lifecycle, and empty/no-results behavior unchanged. No database, migration, RLS, RPC, query, or provider change was made.
- Reworked owner Insights into one dominant accessible status donut/ring with a textual count/percentage legend. Removed repeated status navigation and duplicate Total/Read/Reading/Want to Read/To Buy KPI cards; retained only Average Rating and Rated Books secondary cards, with wide growth and compact balanced rating/category/genre sections.
- Added privacy-safe explanatory copy and EN/TR strings; Insights remains read-only and does not use Notes/Quotes or AI/provider analysis.
- Focused V1.3A.1 component regression covers the anchored filter contract and Concept 1 dashboard presentation. Full local verification and release evidence are recorded at commit time.

## V1.3A — Library Surface + Insights (2026-08-23)

- Optimized the owner `/library` surface without changing discovery, status, selection, sharing, or card behavior: the status row keeps all counts and adds a distinct `/library/insights` link; Search, Filters, Sort, and Select share one responsive toolbar; the grid keeps the existing card identity with denser responsive spacing.
- Added authenticated owner-only `/library/insights`. It is read-only and uses a dedicated `getLibraryInsights(userId)` query plus bounded bulk category/genre reads. It does not select share tokens, Notes/Quotes bodies, evidence, session metadata, provider data, or page/session metrics.
- Insights includes total/status counts, textual status percentages, unrated-safe average rating, rating distribution, `added_at` growth (month or year grouping), owner Categories, and canonical Genres. Empty libraries render one intentional empty state.
- Focused V1.3A production-code tests cover aggregation, read-only query boundaries, Library surface behavior, responsive structure, accessibility labels, EN strings, and dashboard empty states.

## V1.3B — Library Health & Duplicate Review (2026-08-23)

- Added authenticated owner-only `/library/health` with deterministic, read-only findings for validated exact duplicates, conservative possible Work duplicates, multiple editions, and high-value metadata gaps.
- The flow is Detect → Explain → Review → Confirm → Resolve safely. No automatic deletion, merge, provider/AI lookup, cron, background job, or persistent finding table was added.
- Personal duplicate merge is intentionally unavailable because the canonical schema enforces one `user_id` + `work_id` entry. Canonical Work merge is also out of scope.
- Book Detail now discloses the preferred edition and allows an explicit owner-only preferred-edition change when another linked edition is selected. Status, lifecycle, Categories, Rating, Notes, Quotes, and sharing are preserved.
- **V1.3B requires no database migration; health findings are computed read-only from existing canonical data.**

## V1.3B.1 — Library Health Navigation Correction (2026-08-23)

- Removed the maintenance-oriented Library Health action from the primary `/library` browsing surface while retaining Insights, Share Library, status navigation, and all toolbar/grid behavior.
- Added a compact static Library Health entry card to Profile Settings between Library Sharing and Your Data. It links to `/library/health` and does not embed or query the Health dashboard.
- Library Health remains a Library-domain route; only its discoverability entry point moved to Settings. No Health logic, query, database, RLS, RPC, or migration changed.

## V1.3C — Metadata Quality & Library Completion (2026-08-23)

- Connected deterministic Library Health metadata findings to the existing V1.2D explicit Improve Metadata action. Health now names exact missing/weak fields across Cover, Subtitle, Description, Publisher, Publication year, Language, ISBN, Genre, and Author where applicable.
- Metadata findings hand off through one owner-safe `Review book` link with `?focus=metadata`; Book Detail opens the disclosure only. It never auto-runs enrichment, bulk-reviews, or writes from Health.
- ISBN and missing Author remain identity-review findings and are not promised as repairable. Enrichable fields are limited to the existing V1.2D contract; committed `changedFields` and `genresAdded` remain the only result shown to the owner.
- No new enrichment engine, provider, background job, AI review, database migration, RPC change, or persistent Health state was added. Health recomputes from current canonical data after an explicit metadata update.

## V1.3C.1 — Book Detail Category Management Correction (2026-08-23)

- Book Detail now exposes a subtle `Manage` action beside the owner-private Categories heading and opens the existing Category Manager in place.
- Assigned Category chips now show a Category-specific remove label and `×`; this removes the Category from this book only. Manager rename is library-wide, while Manager delete removes the Category and all assignments without deleting books or personal data.
- Delete confirmation uses the real assignment count and explicitly states that books remain. Existing owner-scoped Category actions, RLS, normalized uniqueness, cascade assignment cleanup, and create-and-assign behavior are unchanged.
- No database migration or new RPC was required.
