# Testing Strategy — NU Digital Library V1.3

## 1. Release Gate

The application gate is:

```text
npm run verify:local
git diff --check
```

`verify:local` runs ESLint, TypeScript, deterministic Vitest with at most four workers and no file parallelism, then the production build. Documentation-only edits do not require artificial application tests.

## 2. Test Layers

- Unit tests cover normalization, ISBN handling, candidate resolution, lifecycle, contracts, security boundaries and pure analyzers.
- Component tests cover Library, Book Detail, Add Book, Profile, sharing, Insights, Health, dialogs, EN/TR content and accessibility behavior.
- Integration tests cover provider contracts, ingestion boundaries, query boundaries, deterministic `İnsan Sonrası` regression and mutation firewalls.
- Supabase pgTAP suites cover RLS, grants, atomic RPC behavior, canonical identity, personal-layer privacy, enrichment, bulk organization and import/restore where migrations exist.
- Playwright suites cover local responsive flows and the protected production read-only harness.

## 3. Required Regression Scope

The release gate retains V1.2A–V1.2G and V1.3A–V1.3C.1 coverage: Categories/Genres, personal data, Smart Discovery, enrichment, bulk organization, export, import, Insights, Health, metadata handoff, contextual Category management, public privacy, lifecycle, ingestion, canonical persistence, and deterministic `İnsan Sonrası` behavior.

Tests must call production modules and boundaries rather than reimplementing business rules in fixtures. Query-boundary tests must verify owner authentication, batched reads, excluded private fields and absence of unexpected writes/provider calls.

V1.3.2 public-sharing regression coverage must verify one/multiple/zero canonical Work authors, deterministic ordering, fixed-shape RPC payload privacy, no anonymous `work_authors` table read, and query errors that do not become an empty-library or `Unknown author` fallback. The migration pgTAP suite is `supabase/tests/database/v13_2_public_shared_book_authors.test.sql`.

## 4. Production Read-Only Harness

`npm run test:prod:readonly` is a manual protected workflow. It uses only legitimate `PROD_READONLY_EMAIL` and `PROD_READONLY_PASSWORD` secrets, stores ephemeral auth state in gitignored paths, installs no write path, and checks route availability, privacy, responsive structure and mutation-firewall evidence.

If credentials or the authenticated browser are unavailable, the result is exactly:

`BLOCKED — admin-enforced browser security policy`

It must never be replaced by synthetic production data or reported as PASS.

## 5. Current Baseline

- Vitest baseline: 99 files / 709 tests.
- TypeScript: must pass with no errors.
- Production build: must pass.
- Lint: 0 errors and 6 retained warnings from preserved user-owned `scratch/*` forensic files; application/test-source warnings are not accepted.
- `git diff --check`: clean.

The preserved scratch warnings are intentionally outside the product release surface and must not be hidden with a global rule or broad disable.

## 6. Provider and Network Semantics

Provider tests use controlled outcomes and do not treat live upstream availability as a release prerequisite. A provider `429`, timeout or unavailable response must produce a bounded fallback or explicit unavailable result, not fabricated metadata or a false success.

## 7. Production Safety

Production qualification remains read-only. It must not create books/Categories, change status, enrich metadata, import/export owner data, alter sharing, delete records or run cleanup. Mutation-sensitive tests remain opt-in and separately authorized.

## 8. V1.3.2 Production Record

Founder completed the real shared-Book verification after deployment: `Thinking, Fast and Slow` renders `Daniel Kahneman`. This is recorded as `PASS — Founder production verification`; no token is stored. The authenticated automated harness remains a separate operational qualification and must not be substituted for the Founder result.
