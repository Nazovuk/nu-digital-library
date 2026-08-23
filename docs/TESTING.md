# Testing Strategy Specification — NU Digital Library

## 1. Testing Philosophy & Quality Gate
NU Digital Library requires empirical runtime verification before any phase or feature is marked complete. Automated tests prevent regression across multi-modal ingestion, AI enrichment, privacy security, authentication, and responsive UI components.

---

## 2. Test Layer Pyramid

```
┌─────────────────────────────────────────────────────────┐
│              End-to-End Tests (Playwright)               │  <- User flows, auth, route protection, PWA
├─────────────────────────────────────────────────────────┤
│            Component & Accessibility Tests              │  <- Vitest / React Testing Library, axe-core
├─────────────────────────────────────────────────────────┤
│         Integration Tests (API & RLS Policies)          │  <- Database RLS, Metadata Lookups, Auth Callback
├─────────────────────────────────────────────────────────┤
│                  Unit Tests (Vitest)                    │  <- Utilities, Parsers, Formatters, Schema Validations
└─────────────────────────────────────────────────────────┘
```

---

## 3. Specific Test Specifications

### 3.1 Unit Testing (`Vitest`)
- **Focus**: Pure utility functions, Zod schema validation, metadata parsing, and authentication form validations.
- **Coverage Targets**:
  - ISBN-10 / ISBN-13 normalization and checksum calculation.
  - Search query debouncing logic.
  - Environment variable validation (`src/lib/validation/env.ts`).
  - Auth form validation logic (`tests/unit/auth.test.tsx`).
  - Profile settings and locale switching (`tests/unit/profile.test.tsx`).

### 3.2 Component & Accessibility Testing (`React Testing Library`)
- **Focus**: Isolated component rendering, design system pill state switching, dialog accessibility.
- **Key Test Cases**:
  - Header branding, navigation links, locale toggle, and sign out button rendering.
  - Status Toggle Pill selector state switching (`Read`, `Reading`, `Want to Read`).
  - Accessibility audit for form controls, explicit label linkages, and focus styling.

### 3.3 Integration & Security RLS Testing (`Supabase Local CLI`)
- **Focus**: Verify database Row Level Security policies and server API routes.
- **Critical Security Assertions**:
  - `profiles` RLS: Verified owner update policies and public read policies.
  - `avatars` Storage RLS: Owner bucket upload, update, select, and delete policies verified.
  - `library_notes` / `library_quotes` RLS: User A cannot read or mutate User B's annotations; cross-owner entry insertion is rejected.
  - Rating constraints/ownership: only `NULL` or 1–5 is accepted and other users cannot update the value.
  - Public Share Token RLS: sanitized share functions load approved book fields but **never** return rating, annotations, or annotation identifiers.

### 3.4 End-to-End Testing (`Playwright`)
- **Focus**: Critical user flows across mobile and desktop viewports (`375x667`, `1280x800`).
- **Key E2E Test Flows**:
  1. Unauthenticated route protection: Accessing `/library` or `/profile` redirects to `/sign-in`.
  2. Sign In page render and interactive user input validation.
  3. Sign Up page render with password confirmation.
  4. Forgot password email reset form workflow.

### 3.5 Deployment & Continuous Integration (`GitHub Actions` & `Vercel`)
- **Focus**: Automated post-deployment and commit checks.
- **Verifications**:
  - Health check endpoint `/api/health` returns `200 OK` (`database: connected`).
  - Production build checks (`npm run build`) complete cleanly with 0 TypeScript/ESLint warnings.
  - Vitest test suite (`npm run test`) runs and passes 100%.

### 3.6 V1.2C Smart Search & Discovery regression
- Call the real `filterAndRankLibraryEntries`, structured-filter utilities, Library query boundary, and filter components rather than reproducing their rules in test-only helpers.
- Cover empty/title/author/ISBN/publisher/Category/Genre/Turkish search, exact-over-fuzzy ranking, all Rating modes, Note/Quote existence, full multi-dimensional AND composition, URL preservation/cleanup, every existing sort, and legitimate no-results behavior.
- Prove the owner query uses bulk annotation identifier reads, propagates query errors, and leaves `LibraryClientView` free of independent filtering.
- Retain V1.2A/V1.2B privacy, Categories/Genres, Rating/Notes/Quotes, lifecycle, sharing, ingestion, ISBN provenance, canonical persistence, `İnsan Sonrası`, and production mutation-firewall regressions in the focused release gate.
- Public qualification must confirm that private Rating, Categories, Notes, Quotes, and annotation identifiers remain unavailable through public library, public book, and share-token paths.

### 3.7 V1.2D Canonical Metadata Enrichment regression

- Pure production-module tests cover field-aware no-op/fill/preserve/reject decisions, exact ISBN and Work identity, genuine-description handling, cover trust, deterministic provider priority, partial/all-provider failure, controlled Genre mapping, noisy-subject rejection, and evidence shape.
- Server-action tests prove owner verification, an atomic RPC payload without protected fields, no meaningless write, truthful provider-unavailable state, sanitized persistence errors, and cover cleanup on failed persistence where applicable.
- Component tests prove placement in the existing disclosure, 44px action target, disabled/`aria-busy` loading, duplicate-submit prevention, EN/TR updated/no-improvement/unavailable/error messages, live-region announcements, mobile-safe structure, and recovery from a thrown transport failure.
- `supabase/tests/database/v12d_metadata_enrichment.test.sql` proves RLS/grants, real atomic persistence, Work/preferred-edition/ISBN/personal/lifecycle/sharing preservation, Work-level Genre attachment, Category/Note/Quote preservation, append-only private evidence, duplicate/no-op idempotence, and sanitized public RPC shapes.
- The release gate retains deterministic ingestion, ISBN provenance, canonical persistence, Categories/Genres, personal layer, Smart Discovery, lifecycle, sharing, `İnsan Sonrası`, and mutation-firewall suites. Provider tests mock network outcomes and never hammer live APIs; no production data write is required.

### 3.8 V1.2E Bulk Library Organization regression

- Real-component tests cover selection-off/default navigation, individual/multiple selection, truthful live count, visible-result Select All, Clear/Cancel, discovery-state reset, Category add/remove/no-op messages, all four status actions, destructive confirmation, Escape/focus restoration, EN/TR parity, and 320px-safe stacked controls.
- Server-action tests call the production action and prove authentication, UUID/duplicate/100-entry validation, one RPC invocation, safe errors, actual affected counts, idempotent no-op state, and legacy bulk-delete routing through the same boundary.
- `supabase/tests/database/v12e_bulk_library_organization.test.sql` proves invoker permissions, whole-batch owner/Category validation, atomicity, exact counts, Category orthogonality, all statuses, canonical lifecycle behavior, private-field/Genre/evidence/sharing preservation, deletion cascades, and Work/edition survival.
- Smart Discovery qualification retains the active URL, selects only the server result, refreshes after mutation, and treats zero remaining filtered matches as no-results rather than a true empty library.
- Production qualification is read-only. It must not create Categories, change real statuses, delete entries, create annotations/Genres, or invoke metadata enrichment.

### 3.9 V1.2F Owner Library Export regression

- Pure contract tests cover the versioned JSON marker/shape, complete portable fields, explicit nulls, lifecycle truth, Rating, Category/Genre names, multiple timestamped Notes/Quotes, Unicode, empty libraries, deterministic ordering, safe cover URLs, and allowlist exclusion of IDs, tokens, credentials, evidence, provider/OCR diagnostics, and hidden extra properties.
- CSV tests cover the exact header contract, one row per entry, UTF-8 BOM for Excel interoperability, RFC-style quoting of commas/quotes/line breaks, semicolon-flattened Authors/Categories/Genres, lifecycle/Rating values, annotation counts, and absence of full Note/Quote bodies and implementation internals.
- Route/query tests prove unauthenticated rejection, server-confirmed self ownership despite arbitrary `user_id`, normal RLS-aware client use, bounded safe failures, one owner-entry read plus batched relation reads, empty-library short-circuit, and whole-export failure rather than a misleading partial backup.
- Component tests prove the Profile hierarchy, 44px controls, mobile stacking, EN/TR parity, authenticated no-store download, server filename use, `aria-busy`, live success, safe alert recovery, and duplicate-control disabling.
- Source and frozen regressions prove the export path has no write/RPC/service-role call and that public library/book surfaces acquire no export hook or private annotation read. The focused release set retains Library, Smart Discovery, bulk organization, Categories/Genres, Personal Layer, lifecycle, sharing/public privacy, Book Detail, enrichment, ingestion, ISBN provenance, canonical persistence, deterministic `İnsan Sonrası`, and mutation-firewall coverage.
- Production qualification remains strictly read-only. Lack of legitimate owner browser authentication is reported as blocked rather than bypassed or replaced with synthetic production writes.

### 3.10 V1.2G Safe Import & Restore regression

- Contract tests cover the exact JSON marker/version, byte/book/annotation limits, malformed JSON and unknown fields, prototype-pollution keys, ISBN checksum/equivalence, lifecycle rules, Unicode, safe cover URLs, deterministic normalization/deduplication, invalid-item isolation, and explicit CSV rejection.
- Server-action tests prove server-confirmed authentication, no client owner ID, preview-before-write, bounded RPC payloads/results, invalid-item accounting, safe failures, one confirmed import call, and Library/Profile revalidation only after success.
- Component tests prove Profile placement, JSON-only selection, preview summaries, ambiguous/invalid review, sharing warning, disabled duplicate actions, named confirmation, cancel/import paths, live errors/results, EN/TR parity, 44px targets, and 320px-safe stacking.
- `supabase/tests/database/v12g_safe_library_import.test.sql` proves RPC ACLs, write-free preview, canonical ISBN and no-ISBN matching, ambiguous review, conservative owner/canonical preservation, Category/Note/Quote merge and dedupe, no arbitrary Genre or sharing restoration, idempotent replay, cross-owner isolation, and full transaction rollback.
- Production qualification is read-only: inspect validation, preview, confirmation/cancel, responsiveness, and visible post-deploy integrity without confirming a real owner import or creating cleanup data.

### 3.11 V1.3A Library Surface + Insights regression

- Library surface tests call the real `LibraryClientView`, `StatusFilter`, `LibraryOrganizationFilters`, `SearchBar`, and `SortSelect` and prove status counts, a distinct Insights link without status URL mutation, compact responsive toolbar ordering, five-column desktop density, preserved card identity, and empty-state behavior.
- Insights tests call the real aggregation and dashboard modules and prove all status counts/percentages, rated-only average, unrated and no-rating states, month/year `added_at` grouping, top owner Categories, canonical Genres, textual chart equivalents, EN rendering, and 320px-safe empty structure.
- Query-boundary tests prove server-side owner authentication, bounded bulk reads, no share tokens, Notes/Quotes bodies, evidence/session metadata, service-role use, providers, or writes. No schema, migration, RPC, or production write is part of V1.3A.

### 3.12 V1.3A.1 Filter Popover + Insights refinement regression

- Filter component tests prove hidden-before-interaction behavior, dialog/disclosure ARIA, active count/emphasis, compact desktop anchoring, mobile fixed/bottom-safe classes, all five controls, URL preservation and discovery-only clearing, outside-click/Escape dismissal, focus restoration, keyboard order, and Manage Categories handoff.
- Insights component tests prove the absence of repeated status navigation and duplicate status KPI cards, accessible donut title/description, count/percentage legend, two-card rating summary, wide growth panel, compact supporting panels, empty-state/privacy copy, and panel labels.
- Existing V1.2A/V1.2C filter, Categories/Genres, Smart Discovery, and V1.3A Library-surface regressions remain in the focused gate. No database, migration, RLS, RPC, query, provider, or production-write test is introduced.

### 3.13 V1.3B Library Health & Duplicate Review regression

- Pure analyzer tests prove valid ISBN normalization, malformed-ISBN safety, same-Work exact identity, title/primary-author possible matching, different-author rejection, multiple-edition informational severity, and restrained metadata findings.
- Dashboard tests prove owner-facing labels, healthy/filtered states, safe entry links, no UUID/RPC/technical terminology, and explicit no-automatic-cleanup copy.
- Query-boundary tests prove owner authentication, bounded batch reads, no Notes/Quotes/share tokens/evidence/provider/OCR fields, and no write/RPC/provider path. Book Detail tests prove preferred-edition disclosure and owner action affordances.
- The focused gate retains the V1.3A.1, V1.3A, Book Detail, enrichment, ingestion, privacy, and mutation-firewall regressions. No database migration or production write is part of V1.3B.

### 3.14 V1.3B.1 Library Health navigation correction regression

- Library surface tests prove Health is absent while Insights, Share Library, status controls, toolbar, Add Book, and grid identity remain present.
- Profile tests prove the Health section, owner-facing description, `/library/health` link, mobile-safe full-width action, and absence of embedded findings/dashboard or Health query.
- Existing Health route/dashboard, preferred-edition, Profile export/import, V1.3A/A.1, and prior milestone regressions remain in the focused gate. No database/query/RPC/migration change is introduced.

### 3.15 V1.3C Metadata Quality & Library Completion regression

- Analyzer tests prove exact Cover, Subtitle, Description, Publisher, Publication year, Language, ISBN, Genre, and Author findings, weak-description detection, partial-data recomputation, and ISBN/Author exclusion from enrichable fields.
- Dashboard tests prove localized exact issue labels, `ISBN missing`, the recoverability hint, safe `?focus=metadata` handoff, and no technical/provider terminology.
- Book Detail tests prove the focus link opens the disclosure without invoking enrichment, explicit duplicate-submit protection, exact committed changed fields including Genre count, and distinct no-improvement/unavailable/error states.
- Query/action boundary tests retain owner authentication, bounded bulk reads, no personal/private fields, no new RPC or migration, and Health revalidation only after successful canonical enrichment.

### 3.16 V1.3C.1 Book Detail Category management regression

- Category tests prove Book Detail exposes the existing Manager, assigned chips remain visible, unassign labels include the Category name, and create-and-assign remains functional.
- Manager tests prove prefilled rename, duplicate/invalid validation, success/error feedback, library-wide rename semantics, explicit one/many/unused delete copy, real usage counts, focus trapping/Escape/restoration, and no-book-deletion wording.
- Existing V1.2A schema/RLS/cascade assertions prove Category deletion affects only Category and junction assignments; V1.3C metadata, Health, lifecycle, sharing, public privacy, and personal-layer regressions remain in the gate.
