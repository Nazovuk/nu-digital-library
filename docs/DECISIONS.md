# Architecture Decision Records (ADR) — NU Digital Library

## ADR-001: Responsive PWA Prioritised Over Native Mobile Apps
- **Status**: Decided
- **Context**: The product must work seamlessly across desktop and mobile devices while minimising cross-platform development overhead.
- **Decision**: Build initially as a responsive web application and Progressive Web App (PWA) using Next.js, HTML5 camera APIs, and Web App Manifests. Native iOS/Android wrapper development deferred to post-MVP.
- **Consequences**: Single codebase to maintain; instant updates without app store approval friction; full camera barcode access via web browser APIs.

---

## ADR-002: Next.js (App Router) & TypeScript Core Stack
- **Status**: Decided & Verified in Phase 1
- **Context**: Need a unified full-stack framework with React Server Components, server actions, robust SEO capabilities for shared public links, and strict type safety.
- **Decision**: Standardise on Next.js (App Router, Next.js 16) with strict TypeScript.
- **Consequences**: Simplified data fetching using server components; secure server-only execution for AI API keys; excellent Vercel deployment integration.

---

## ADR-003: Supabase as Primary Backend (PostgreSQL, Auth, Storage)
- **Status**: Decided & Verified in Phase 1
- **Context**: Require a unified relational database, authentication system, storage service, and fine-grained authorization policies without managing custom infrastructure.
- **Decision**: Use Supabase for PostgreSQL database (`xysuysrxtogicwixjrqz`), Supabase Auth for identity management, and Supabase Storage for cover image hosting. Enforce Row Level Security (RLS) across all tables.
- **Consequences**: Reduced backend boilerplate; declarative database security via SQL RLS policies; seamless client session handling.

---

## ADR-004: Vercel Deployment & GitHub Private Repository
- **Status**: Decided & Verified in Phase 1
- **Context**: Application hosting requiring zero-downtime deployments, automatic preview environments, edge network distribution, and serverless API route execution.
- **Decision**: Host source code in a GitHub private repository (`nu-digital-library`) and deploy via Vercel continuous integration (`nu-digital-library.vercel.app`).
- **Consequences**: Frictionless Next.js optimization; instant deployment pipeline on Git push; serverless function scalability.

---

## ADR-005: Omission of Sanity CMS
- **Status**: Decided
- **Context**: Evaluate whether an external headless CMS (Sanity) is required.
- **Decision**: Explicitly exclude Sanity CMS.
- **Justification**: NU Digital Library manages user catalog entries and API-sourced bibliographic metadata. There is no requirement for editorial publishing or marketing content management. PostgreSQL holds all application data.

---

## ADR-006: Omission of Render Process Hosting
- **Status**: Decided
- **Context**: Evaluate whether dedicated persistent servers or background worker hosts (Render) are required.
- **Decision**: Explicitly exclude Render.
- **Justification**: All MVP workloads (API lookups, cover vision processing, AI summaries, RLS authorization) operate comfortably within Next.js serverless functions on Vercel and Supabase. No long-running daemon workers exist.

---

## ADR-007: Multi-Tier Bibliographic Metadata Strategy
- **Status**: Decided
- **Context**: Need reliable metadata auto-retrieval (title, author, cover, publisher, year, ISBN) with minimal user manual typing.
- **Decision**: Use Google Books API as primary source, falling back automatically to Open Library API. Manual form entry provided only when both external sources fail to find a match.
- **Consequences**: High metadata match rates (>90%); fallback resilience during API outages.

---

## ADR-008: Abstracted Server-Side AI Service Layer

- **Status**: SUPERSEDED by ADR-037 (V1.3 Product Completion); retained as historical architecture.
- **Context**: AI is needed for category assignment, topic tagging, concise spoiler-free summaries, and recommendations with rationale. Provider flexibility is essential.
- **Decision**: Abstract all AI calls behind a server-side `IAIService` interface. Initial implementation backed by Google Gemini API / OpenAI API.
- **Consequences**: API keys remain securely hidden on server; underlying AI model can be swapped without modifying client components; responses cached in DB to minimize API costs.

---

## ADR-009: Private-by-Default Personal Notes
- **Status**: Superseded by ADR-026 in V1.2B
- **Context**: User personal notes must remain private to prevent accidental disclosure when sharing library lists.
- **Decision**: The original speculative single-note `user_notes` shape was never migrated. ADR-026 replaces it with the implemented multi-note personal layer.
- **Consequences**: Complete privacy guarantee for personal user thoughts.

---

## ADR-010: Internationalization (i18n) Preparedness
- **Status**: Decided & Implemented in Phase 1 & Expanded in Phase 2 & Phase 3
- **Context**: Product must support English (`en`) and Turkish (`tr`) from early releases.
- **Decision**: Implemented a type-safe, lightweight dictionary strategy (`src/lib/utils/i18n.ts`) compatible with React 19 and Next.js 16 App Router RSC & Client Components without client bundle bloat or hydration mismatches.
- **Consequences**: Zero-dependency i18n architecture ready for full multi-language translations in future phases.

---

## ADR-011: Phase 1 Initial Schema & RLS Scope
- **Status**: Decided & Applied in Phase 1
- **Context**: Need to establish foundational database schema without deploying speculative tables prior to feature implementation.
- **Decision**: Deployed `20260726000000_initial_schema.sql` containing `profiles` table, `handle_updated_at` trigger, `on_auth_user_created` trigger, and strict owner-only RLS policies.
- **Consequences**: Clean foundation schema verified live on remote Supabase instance `xysuysrxtogicwixjrqz`.

---

## ADR-012: Environment Variable Validation & Service Role Protection
- **Status**: Decided & Implemented in Phase 1
- **Context**: Need robust type-safe environment variable checking without risking server secret exposure to client bundles.
- **Decision**: Created `src/lib/validation/env.ts` using Zod. Public variables validated for client access, server-only variables (`SUPABASE_SERVICE_ROLE_KEY`) restricted via server guards and `createAdminClient` in `src/lib/supabase/admin.ts`.
- **Consequences**: Guaranteed secret isolation and runtime validation.

---

## ADR-013: Security Incident Remediation & Credential Rotation Standard
- **Status**: Decided & Executed in Phase 1 Security Incident Remediation
- **Context**: Exposure of sensitive keys in logs requires immediate remediation, empirical revocation testing, and secure Keychain storage.
- **Decision**:
  1. Rotated database password via Supabase Management API (`PATCH /v1/projects/xysuysrxtogicwixjrqz/database/password`).
  2. Stored replacement database password securely in macOS Keychain under service name `nu-digital-library-db-pass`.
  3. Enforced strict output redaction: no secret fragment, prefix, or hash may be logged or displayed.
  4. Updated local `.env.local` and Vercel Production/Preview environment variables automatically.
- **Consequences**: Empirical security verification enforced across all present and future development workflows.

---

## ADR-014: Historical Read Date (`read_at`) Specification
- **Status**: Decided in Phase 2 & Implemented in Phase 3
- **Context**: Need a simple historical date timestamp for books marked as `Read` without creating reading habit logs or calendar session tracking.
- **Decision**: Add `read_at` (DATE nullable) to `user_library_entries`. Automatically default to addition date when added as `Read`, preserve historical `read_at` when status changes away from `Read`, reuse existing `read_at` if returned to `Read`, and allow manual edit/save.
- **Consequences**: Clean historical timestamp without habit tracking or complex session logs.

---

## ADR-015: Single Layout Ownership & Dual-OTP Callback Verification
- **Status**: Decided in Phase 2 Hotfix
- **Context**: Header and footer rendered twice on authenticated pages due to root layout duplication. Email verification links landed on error page due to missing `token_hash` OTP exchange handling and open-redirect vulnerability in callback route.
- **Decision**:
  1. Transfer application `<Header>` and `<Footer>` ownership exclusively to `src/app/(app)/layout.tsx`. Remove layout elements from RootLayout and individual page components.
  2. Implement dual-mode OTP/PKCE exchange in `src/app/auth/callback/route.ts` supporting both `token_hash` + `type` (`verifyOtp`) and `code` (`exchangeCodeForSession`).
  3. Enforce strict relative URL sanitization (`getSafeRedirectPath`) on `next` parameters.
- **Consequences**: Exactly one header and footer rendered across all authenticated pages. Zero post-verification error screens.

---

## ADR-016: Atomic Security Definer RPC for Manual Book Ingestion & Global Table Revocation
- **Status**: Decided & Implemented in Phase 3
- **Context**: Prevent ordinary authenticated clients from inserting arbitrary data directly into global bibliographic tables (`books`, `authors`, `book_authors`).
- **Decision**:
  1. Revoke direct `INSERT`, `UPDATE`, `DELETE` access on `books`, `authors`, and `book_authors` from `authenticated` and `anon`.
  2. Implement `add_manual_book_to_library` PostgreSQL RPC as a `SECURITY DEFINER` function with fixed search path (`SET search_path = public`).
  3. Derive caller identity strictly from `auth.uid()`, rejecting unauthenticated execution.
  4. Perform normalized author lookup/creation, book creation, `book_authors` junction link, and `user_library_entries` creation transactionally.
- **Consequences**: Bulletproof DB security model where clients cannot contaminate global tables directly.

---

## ADR-017: Barcode Scanner Selection & Lifecycle Management
- **Status**: Decided & Implemented in Phase 4
- **Context**: Need a fast, client-side barcode scanning solution for book ISBN barcodes (EAN-13 / ISBN-13) across mobile and desktop browsers without sending video frames to external servers. `html5-qrcode` was rejected due to project maintenance status. `@zxing/library` direct usage was replaced by `@zxing/browser` (^0.1.5) as the primary browser wrapper.
- **Decision**:
  1. Use `@zxing/browser` as the primary barcode scanner library, configured specifically for `EAN-13` formats to optimize performance and prevent false detections.
  2. Utilize browser-native `BarcodeDetector` API when present as an optional fast path, falling back seamlessly to `@zxing/browser`.
  3. Enforce strict stream cleanup: camera video tracks are stopped immediately upon detection, user cancellation, error, or route unmount.
- **Consequences**: Zero-server-cost barcode scanning, instant mobile camera release, and clean route unmounting.

---

## ADR-018: Server-Side Candidate Revalidation & Controlled Cover Storage Mirroring
- **Status**: Decided & Implemented in Phase 4
- **Context**: Prevent clients from injecting unvalidated metadata or arbitrary external cover URLs into the database, while supporting optional Google Books API access with seamless fallback to Open Library.
- **Decision**:
  1. Browser components submit only candidate selection parameters (`provider`, `providerId`, `selectedIsbn`, `status`).
  2. Server action re-fetches and validates the candidate from external providers (`google-books` or `open-library`) on the server.
  3. Server downloads provider cover image, validates MIME type and size (< 5MB), and uploads a controlled copy to the `book-covers` Supabase Storage bucket (`{userId}/{uuid}.{ext}`).
  4. If `GOOGLE_BOOKS_API_KEY` is unconfigured, Google Books is cleanly skipped and Open Library acts as the primary external provider without user-facing errors.
- **Consequences**: Protection against SSRF and arbitrary database URL injection, verified cover mirroring, and resilient fallback execution.

---

## ADR-019: Modular Metadata Provider Architecture & Preserved ISBN Fallback Recovery
- **Status**: Decided & Implemented in Phase 4 Metadata Coverage Hotfix
- **Context**: Real production testing revealed that Google Books and Open Library alone do not provide complete metadata coverage for all commercial, Turkish, and regional editions (e.g. ISBN `9786256896246` Neksus / Yuval Noah Harari, ISBN `9798257358173` The Digital Collar).
- **Decision**:
  1. Abstract metadata lookup behind a modular `BookMetadataProvider` interface (`id`, `enabled`, `lookupByIsbn`, `searchByTitleAuthor`).
  2. Search sequence: (1) Local Internal Catalog -> (2) Exact-ISBN external providers (Google Books, Open Library) -> (3) Optional ISBNdb commercial provider (`ISBNDB_API_KEY`) -> (4) Candidate normalization, Turkish diacritic normalization (`normalizeTurkishText`), and ranking by `matchType` (`exact_isbn` > `exact_provider_edition` > `probable_edition` > `work_level` > `manual`).
  3. When an ISBN scan returns no catalog candidate, preserve the scanned ISBN-13 through all fallback routes (Scan Cover, Add with this ISBN, Search by Title or Author) without requiring re-typing.
  4. When a no-result ISBN is added manually or via OCR assist, store `primary_isbn` in global `books` table with `metadata_source = 'manual'`. Subsequent scans of the exact same ISBN resolve immediately from the local internal database.
- **Consequences**: Deterministic recovery for regional and self-published editions, accurate local catalog learning, and zero silent edition mismatches.

---

## ADR-021: Free-First & Bring Your Own Provider (BYOP) AI Architecture

- **Status**: SUPERSEDED by ADR-037 (V1.3 Product Completion) for current product scope; retained as historical provider work.
- **Context**: Product rule mandates that NU Digital Library must not require the Product Owner to fund per-user AI usage, while giving users full control to connect their own OpenAI, Gemini, Anthropic, or custom OpenAI-compatible API keys.
- **Decision**:
  1. *Key Isolation*: Dedicated 32-byte `PROVIDER_ENCRYPTION_KEY` and `PROVIDER_ENCRYPTION_KEY_VERSION` secrets using AES-256-GCM. Fails closed if missing or malformed (no Supabase service role fallback).
  2. *Strict Credential Boundary*: Ciphertext, IV, and auth tags are NEVER returned to browser components. Server actions return masked metadata (`sk-...4a19`) only.
  3. *Hardened SSRF Guard*: HTTPS default enforcement, private IP range blocking (`10.x`, `172.16-31.x`, `192.168.x`, `127.x`, `169.254.x`), loopback rejection, and DNS pre-resolution for custom endpoints.
  4. *Staged Bookshelf Scan*: "Quick Scan" operates 100% free with Web Standard APIs & client Canvas 2D. "Enhanced Scan" executes connected AI on unresolved spines only with user consent.
  5. *Edition Safety*: Connected AI suggestions carry `connected_ai_suggestion` provenance and match type `probable_edition`. Hallucinated ISBNs or publisher overrides are discarded unless corroborated by OCR text or provider catalogs.
- **Consequences**: Zero cloud API key funding requirement for the Product Owner, robust credential security, SSRF protection, and high-precision spine metadata recovery.

---

## ADR-022: Opt-In Live Database and External Integration Tests

- **Status**: Decided & Implemented during 2026-08-21 P0 recovery
- **Context**: Several integration files loaded `.env.local` into a shared Vitest worker. A production smoke cleanup selected canonical titles and ISBNs rather than test-owned identifiers, allowing a default local test run to delete a real owner entry.
- **Decision**:
  1. Default Vitest runs exclude live database, external-network/OCR, and browser parity suites.
  2. Default Vitest workers force `SUPABASE_SERVICE_ROLE_KEY` to an empty value.
  3. Live reads require `RUN_LIVE_DB_READ_TESTS=true`; live writes require `RUN_LIVE_DB_WRITE_TESTS=true`; browser parity and external integration suites use their own explicit opt-in flags.
  4. Production-write tests must never clean up by canonical title, ISBN, or shared Work identity.
- **Consequences**: `npx vitest run` is deterministic and cannot mutate production by inheriting a service-role credential. Live integration evidence remains available only through intentional, separately authorized commands.

---

## ADR-023: Authenticated Production Read-Only Browser Gate

- **Status**: Decided & Implemented during V1.1A Batch 1
- **Context**: Existing browser specs could silently return when credentials or authenticated controls were absent, and some exercised write paths. Component fixtures could not prove the deployed browser → Next route → server query → `LibraryClientView` → `BookCard` boundary or distinguish a genuine empty library from a query failure.
- **Decision**:
  1. Keep production browser regression in a separate Playwright configuration and manual/protected workflow, outside default CI and destructive integration suites.
  2. Require a dedicated secret-injected account. Missing secrets terminate with an explicit non-zero SKIPPED result.
  3. Block and fail on same-origin or Supabase write requests, except authentication token refresh; compare relational status counts before and after every complete run.
  4. Derive expected card/filter/search behavior from the live DOM and relational counts, never from historical fixed book totals.
  5. Treat application error boundaries and relevant runtime/network failures as failures, never truthful empty states.
  6. Store authentication and safety artifacts only in gitignored paths and delete them after execution.
- **Consequences**: Production UI regressions can be checked through the real authenticated read path without changing owner data. The suite intentionally cannot validate ingestion writes, share toggles, status/date updates, deletion, OCR/provider side effects or canonical persistence mutations.

---

## ADR-024: Semantic UI Tokens and Accessible Shell Primitives

- **Status**: Decided & Implemented during V1.1A Batch 2
- **Context**: Shared controls and reading-status surfaces used inconsistent raw Tailwind colors, spacing and focus behavior. The application shell also lacked a reusable accessible dialog contract and nested-route active navigation semantics.
- **Decision**:
  1. Define the dark slate/amber foundation as semantic CSS variables in `src/app/globals.css`, exposed to Tailwind through `@theme inline` aliases.
  2. Keep reading statuses visually distinct through a single typed status-to-token mapping: Read (emerald), Reading (sky), Want to Read (violet), and To Buy (rose). Status text remains present so color is never the only signal.
  3. Standardize shared Button, Card and Badge primitives around semantic action, surface, border, radius, shadow and minimum touch-target tokens.
  4. Treat 44px as the default interactive target. Compact controls may use 36px only where dense layout is intentional and an accessible name remains available.
  5. Use the shared Dialog primitive for common modal behavior: dialog naming, modal semantics, initial focus, focus trapping, Escape/overlay dismissal, body scroll locking and focus restoration.
  6. Keep the existing route structure and business behavior unchanged; specialized workflow modals can migrate incrementally when their behavior receives equivalent regression coverage.
- **Consequences**: New shared UI can use stable semantic primitives without duplicating raw palette choices. Header and Share dialog behavior now have direct component-level accessibility coverage; no query, schema, ingestion, sharing or mutation contract changes.

---

## ADR-025: Separate Personal Categories from Canonical Genres

- **Status**: Decided & Implemented in V1.2A
- **Context**: Personal shelf organization and canonical bibliographic classification have different ownership, privacy, lifecycle, and identity requirements. Treating both as one global category model would leak private labels and attach edition-independent metadata at the wrong boundary.
- **Decision**:
  1. Store owner-defined Categories in `library_categories` and attach them to `user_library_entries` through `user_library_entry_categories`.
  2. Normalize category names per owner and reject same-owner duplicates while allowing different users to use the same name.
  3. Store canonical Genres globally in `genres` and attach them to `works` through `work_genres`; genres are read-only to ordinary users in V1.2A.
  4. Keep Category queries and UI owner-only. Public library and public book surfaces may expose canonical Genres but never Categories.
  5. Combine active Category and Genre filters with AND semantics. Filter state uses stable UUID URL parameters and invalid/deleted category identifiers are removed safely.
- **Consequences**: Category deletion only cascades through private assignments and cannot delete library, Work, or edition identity. Genre classification is consistent across editions. Existing lifecycle, ingestion, sharing permissions, and Work/Edition/ISBN resolution remain unchanged.

---

## ADR-026: Owner-Private Personal Book Layer and Sanitized Sharing

- **Status**: Decided & Implemented in V1.2B
- **Context**: Rating is a single value on the owner/library relationship, while Notes and Quotes are repeatable annotations. The existing public-select policy on `user_library_entries` could not provide column-level privacy once a personal rating column was added.
- **Decision**:
  1. Store nullable 1–5 `rating` on `user_library_entries`; store repeatable annotations in `library_notes` and `library_quotes`.
  2. Enforce annotation ownership with owner-only RLS, explicit grants, and composite `(entry_id, user_id)` foreign keys.
  3. Restore direct `user_library_entries` SELECT to owner-only. Preserve existing public-library and shared-book behavior through fixed-shape `get_public_library_entries` and `get_public_shared_entry` functions that omit all personal-layer fields.
  4. Keep rating compact in My Library; keep Notes and Quotes collapsed in a Personal section. Do not add any of them to Book Cards or public views.
- **Consequences**: Share tokens cannot select ratings or annotations, existing entries naturally begin with `rating = NULL`, and annotation deletion cannot delete canonical Work/Edition identity. Future `rating`, `has:notes`, and `has:quotes` filters remain schema-feasible without redesign.

---

## ADR-027: Server-Owned Deterministic Library Discovery

- **Status**: Decided & Implemented in V1.2C
- **Context**: Library search was applied in the server query and then reconstructed in `LibraryClientView`. Counts came from another query, leaving a historical failure class where correct status badges could coexist with zero rendered cards. V1.2B made Rating and annotation existence available for private discovery without allowing those fields on public routes.
- **Decision**:
  1. Make the owner server/data layer the only source of truth for the card collection. The client manages URL interactions and renders the returned entries without reapplying search rules.
  2. Keep normal free text deterministic across bibliographic identity plus private Category and canonical Genre names. Rank exact ISBN, exact normalized title, title, author, subtitle, publisher, Category, and Genre in that order; fuzzy matching remains a conservative suggestion only.
  3. Compose status, Category, Genre, discrete Rating, Has Notes, Has Quotes, and free text with AND semantics. Persist meaningful state through `q`, `status`, `sort`, `category`, `genre`, `rating`, `has_notes`, and `has_quotes` URL parameters.
  4. Hydrate Note/Quote existence using bulk identifier-only owner queries. Do not load annotation bodies into the Library and defer annotation-content search until a justified private search architecture exists.
  5. Keep public search on sanitized public rows and canonical Genres only. Do not accept or expose Rating, Categories, Notes, or Quotes through public discovery.
  6. Propagate data-query failures to the existing safe route error boundary; never translate a failed query into an empty collection.
- **Consequences**: Refresh and browser navigation reproduce one deterministic result, counts/cards cannot diverge through client re-filtering, Book Cards remain uncluttered, and no AI/provider call, external search service, schema migration, or annotation-content exposure is introduced.

---

## ADR-028: Evidence-Gated Canonical Metadata Enrichment

- **Status**: Decided & Implemented in V1.2D
- **Context**: The prior Book Detail enrichment action returned success without a canonical mutation. Canonical Genres existed but lacked a safe provider-evidence population path. Reusing ingestion replacement semantics would risk changing a user's physical edition, while generic provider-field spreading could degrade stronger metadata.
- **Decision**:
  1. Make enrichment an explicit owner-triggered post-ingestion action. Verify entry ownership and current Work/preferred-edition identity before provider lookup and again inside one locked service-role-only transaction.
  2. Query only Google Books, Open Library, and optional configured ISBNdb concurrently. Treat provider unavailability separately from a valid no-improvement result and keep retries bounded.
  3. Use field-specific merge rules: exact Work title/author identity for subtitle and genuine description; exact canonical ISBN equivalence for publisher, year, language, and cover. Never accept title, author, ISBN, Work, preferred-edition, or personal-field changes.
  4. Preserve any valid or user-backed cover. Mirror an accepted provider cover through the existing SSRF/MIME/size-validated Storage path before persistence.
  5. Map provider subjects deterministically into a small controlled Genre vocabulary. Attach Genres to Work, never create Categories, ignore noisy subjects, and use no AI.
  6. Persist accepted field/Genre evidence in private append-only `metadata_enrichment_evidence`. Keep it outside all public RPC payloads; expose only concise user-facing outcomes.
- **Consequences**: Enrichment can genuinely improve missing metadata without re-resolving the book. Exact ISBN and preferred edition remain immutable in this path, Genre discovery improves automatically through existing Work mappings, provider failures cannot masquerade as success, and audit provenance stays service-private.

---

## ADR-029: Visible-Result Bulk Organization with One Invoker Transaction

- **Status**: Decided & Implemented in V1.2E
- **Context**: The Library already selected personal entry IDs but retained selections across changed discovery results, and its direct bulk delete could silently ignore non-owned/missing IDs while reporting an inferred count. Category loops would also risk partial success and N+1 mutations.
- **Decision**:
  1. Keep selection client-local and keyed only by `user_library_entries.id`. Select All is exactly the authoritative entries rendered for the current server-owned Smart Discovery result.
  2. Clear selection whenever status, search, sort, Category, Genre, Rating, Has Notes, or Has Quotes URL state changes, and after every successful/no-op bulk mutation.
  3. Route Category add/remove, status change, and confirmed personal-entry deletion through one `SECURITY INVOKER` PostgreSQL function. Validate and lock all 1–100 distinct IDs plus any Category before mutating; reject the full action on any ownership/validation mismatch.
  4. Return actual affected rows. Category operations are idempotent. Status mutation writes only `status`, preserving every orthogonal field and the existing read-date trigger contract.
  5. Keep bulk organization private and personal: no Work/edition, ISBN, preferred edition, Genre, enrichment evidence, sharing, Rating, Note, Quote, provider, AI, or reading-process expansion.
- **Consequences**: One user action produces one coherent database mutation and one Library revalidation. Filtered rows may correctly disappear after organization without becoming a query-error or true-empty state. Confirmed removal retains existing personal cascade semantics while canonical catalogue identity survives.

---

## ADR-030: Versioned On-Request Owner Library Export

- **Status**: Decided & Implemented in V1.2F
- **Context**: Owners need an independent portable record of their complete library, but a database dump would expose implementation identifiers and a persistent export system would add unnecessary storage, token, expiry, and cleanup risks.
- **Decision**:
  1. Generate exactly JSON and CSV through one authenticated GET route. Resolve identity with the server-side Supabase session, use the normal RLS-aware client, accept no `user_id`, and persist no export artifact.
  2. Define JSON marker `nu-digital-library-export`, schema version `1`, explicit nulls, semantic names, and no internal UUID dependency so a future Import milestone can parse the file without implementing Import now.
  3. Treat JSON as the complete library backup: portable book/edition fields, lifecycle, Rating, Category/Genre names, and timestamped Notes/Quotes. Treat CSV as a quoted UTF-8 BOM summary with annotation counts, not bodies.
  4. Hydrate with one owner-entry query plus batched relationship reads. Order books by addition time descending and a portable bibliographic tie-breaker; order annotations chronologically.
  5. Explicitly whitelist output fields. Exclude user/entry/Work/edition/organization/annotation/evidence IDs, share tokens and URLs, credentials, sessions, provider/OCR diagnostics, environment data, and enrichment evidence.
  6. Include only safe, durable HTTPS cover display URLs. Reject signed or credential-bearing URLs, private/reserved hosts, placeholders, and embedded binaries.
- **Consequences**: Export stays read-only, owner-scoped, deterministic for the same snapshot/export timestamp, storage-free, and compatible with future semantic restoration. No schema, migration, service-role path, public endpoint change, Import, scheduled job, or sharing-semantic change is required.

---

## ADR-031: Previewed, Conservative, Atomic Library Restore

- **Status**: Decided & Implemented in V1.2G
- **Context**: The portable V1.2F JSON backup contains enough semantic identity and owner data for restoration, but blindly replaying it could duplicate canonical Works, overwrite stronger local data, recreate arbitrary Genres, or activate stale sharing state.
- **Decision**:
  1. Accept only JSON marker `nu-digital-library-export`, integer version `1`, at most 5 MiB and 1,000 books. Strictly allowlist every envelope/book/nested field, validate lifecycle and ISBN consistency, and reject CSV import.
  2. Parse on the server, derive identity with `supabase.auth.getUser()` and `auth.uid()`, expose a write-free preview, and require an explicit confirmation before one atomic import RPC.
  3. Resolve exact canonical ISBN first. Without ISBN, reuse only one exact normalized title/primary-author Work and one unambiguous edition; otherwise return `review_required` without writing.
  4. Preserve existing canonical and owner values. Create only safely unresolved new books through the approved ingestion path; merge missing lifecycle/Rating values, normalized Categories, and deduplicated Notes/Quotes without deleting anything.
  5. Treat exported Genre and sharing values as informational. Never create arbitrary canonical Genres, enable sharing, or restore share tokens.
- **Consequences**: Repeating the same backup is a truthful no-op, ambiguous books remain visible for manual follow-up, and a persistence failure rolls back the full confirmed batch. The import adds no CSV parser, background job, service-role browser path, or production qualification write.

## ADR-032: Contextual Library Filters and Single-Composition Insights

- **Status**: Decided & Implemented in V1.3A.1
- **Context**: The Library toolbar needed more usable organization controls without consuming persistent page space, while Insights repeated the Library status navigation and duplicated the same status counts in a KPI row.
- **Decision**:
  1. Keep filter state in the existing URL contract and render the controls in a compact anchored popover on desktop/tablet, with a bottom-safe fixed dialog presentation on narrow screens. Preserve outside-click/Escape dismissal, focus restoration, active count indication, and the existing Category/Genre/Rating/Notes/Quotes semantics.
  2. Present status composition once as an accessible donut/ring with a textual count/percentage legend. Remove repeated status navigation and duplicate Total/Read/Reading/Want to Read/To Buy cards; retain Average Rating and Rated Books as the only secondary KPI cards.
  3. Keep Insights read-only and privacy-safe. No schema, migration, RLS, RPC, query, provider, AI, annotation-body, or production-data change is part of this refinement.
- **Consequences**: The Library remains the navigation authority for status filtering, the filter controls are available on demand at small widths, and Insights communicates composition without presenting the same status data twice.

## ADR-033: Computed Library Health Without Destructive Merge

- **Status**: Decided & Implemented in V1.3B
- **Context**: Owners need a trustworthy way to review duplicate-looking records and edition quality without risking canonical data or private annotations.
- **Decision**:
  1. Compute findings on demand from the authenticated owner's entry, Work, author, preferred-edition, and linked-edition allowlist. Do not persist findings or run providers, AI, cron, or background jobs.
  2. Treat validated ISBN/Work identity as exact evidence; treat title plus primary author across different Works as review-only; treat multiple editions as informational. Never infer duplicates from malformed ISBNs or title alone.
  3. Do not implement personal merge while `UNIQUE(user_id, work_id)` is canonical, and do not merge canonical Works in this milestone.
  4. Keep resolution owner-confirmed and edition-safe: changing `preferred_edition_id` is the only mutation and preserves every personal, lifecycle, category, annotation, and sharing field.
- **Consequences**: V1.3B requires no database migration; the health route is read-only and all destructive cleanup remains a later, separately authorized design.

## ADR-034: Move Library Health Entry Point to Profile Settings

- **Status**: Decided & Implemented in V1.3B.1
- **Context**: The Health capability is approved, but placing a maintenance action beside routine Library browsing controls made the primary surface unnecessarily busy.
- **Decision**:
  1. Remove the Library Health link from `/library` without replacing it with an icon or overflow action.
  2. Add a compact static Profile Settings card after Library Sharing and before Your Data, linking to `/library/health`.
  3. Keep the route Library-owned and leave Health detection, preferred-edition behavior, privacy, queries, schema, RLS, RPCs, and migrations unchanged.
- **Consequences**: Routine Library browsing is simpler while the occasional maintenance capability remains discoverable in the settings hierarchy. Profile rendering performs no Health query.

## ADR-035: Connect Health Findings to Existing Metadata Enrichment

- **Status**: Decided & Implemented in V1.3C
- **Context**: Health identified metadata gaps, but a second repair engine would risk identity drift, duplicate provider calls, and unclear writes.
- **Decision**:
  1. Compute exact canonical metadata findings from current Health data and expose only owner-facing field labels.
  2. Link each metadata finding to the existing Book Detail disclosure with `?focus=metadata`; the link never invokes enrichment.
  3. Keep V1.2D as the sole explicit enrichment path. ISBN and missing Author remain identity review, while only the existing safe fields and atomic committed result (`changedFields`, `genresAdded`) are shown.
  4. Recompute Health after a successful explicit update; do not persist resolved flags or add a migration/RPC/provider/background surface.
- **Consequences**: Health and enrichment share one truthful handoff while canonical identity, personal data, and explicit-action boundaries remain unchanged.

## ADR-036: Reuse Category Manager from Book Detail

- **Status**: Decided & Implemented in V1.3C.1
- **Context**: Owners need to correct Category names without leaving a Book Detail, but Category persistence already has the required owner-scoped actions and safety guarantees.
- **Decision**:
  1. Add a secondary Book Detail `Manage` action that opens the existing Category Manager dialog.
  2. Keep chip removal as an explicit current-book-only unassignment; keep rename library-wide; keep delete owner-library-wide with assignment-count confirmation.
  3. Reuse existing Category actions, RLS, normalized uniqueness, and cascade junction cleanup. Do not add migration, RPC, or book deletion behavior.
- **Consequences**: Category corrections are contextual and explicit while the single Category architecture and all book/personal data semantics remain unchanged.

## ADR-037: V1.3 Product Completion and Maintenance Mode

- **Status**: Decided & Implemented in V1.3.1
- **Context**: The approved Library, personal-data, metadata-quality, sharing and portability surfaces now cover the intended NU Digital Library promise. Earlier documents still described AI summaries, recommendations, social/reading features and unfinished phase work as current requirements.
- **Decision**:
  1. Declare V1.3 product-complete with a small polish backlog.
  2. Treat the current operating mode as maintenance and real-usage feedback; no evidence-backed V1.4 milestone is currently justified.
  3. Keep AI summaries/recommendations, social features, reading tracking, ebook features, household/loan management and automatic background enrichment outside the current product.
  4. Admit a future feature only after evidence of a recurring owner problem, material core-product impact, an actual gap in the existing product and justified complexity.
  5. Preserve older AI/provider and phase decisions as historical records only, marked superseded where they conflict with this decision.
- **Consequences**: Documentation has one current product authority, maintenance work remains bounded, and no product behavior, schema, RLS, RPC, migration or public payload changes are implied by this decision.

## ADR-038: Canonical Authors in Public Shared Book Payloads

- **Status**: Decided & Implemented in V1.3.2
- **Context**: Public shared Books showed `Unknown author` even when the canonical Work had authors. The public server path attempted a direct `work_authors` read, but that junction is intentionally authenticated-only.
- **Decision**:
  1. Keep `work_authors` closed to `anon` and project only ordered canonical author names from the existing `SECURITY DEFINER` fixed-shape public Library/Book RPCs.
  2. Hydrate public clients from `author_names` with local non-database identifiers; never expose internal author or Work relation IDs for this purpose.
  3. Preserve the public privacy allowlist and all existing title, cover, edition and profile behavior. A true authorless Work returns an empty list and uses the localized fallback; RPC/query errors remain errors.
- **Consequences**: Public Book and Library author identity is restored without broad table access, private payload widening, a second public endpoint or a title/UI redesign.
