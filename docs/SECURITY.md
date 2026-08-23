# Security & Privacy Specification — NU Digital Library

## 1. Incident Remediation & Credential Rotation Protocol
- **Incident Management Policy**:
  - Any credential or secret token exposed in visible output, logs, or command history is treated as instantly compromised.
  - Exposure triggers an immediate, non-negotiable credential rotation workflow.
- **Database Password Policy**:
  - Maintained securely in macOS Keychain under service name `nu-digital-library-db-pass` for local workflows.
  - Database password rotations are executed directly through the Supabase Management API without exposing plaintext values in shell command arguments or output logs.
- **Supabase Privileged Keys**:
  - `SUPABASE_SERVICE_ROLE_KEY` is maintained exclusively in secure server environment variables (`.env.local` locally and Vercel Environment Variables in production/preview).
  - Rotations must be verified empirically by testing that the old key returns `401 Unauthorized` and the new key returns `200 OK`.

---

## 2. Authentication & Ownership Boundaries
- **Provider**: Supabase Auth (JWT-based session management).
- **User Ownership**: Personal library records (`user_library_entries.rating`) and annotations (`library_notes`, `library_quotes`) are strictly bound to `auth.uid()`.
- **Identity Isolation**: A user can never read, modify, or delete another user's library items unless explicitly exposed through an active public share token.

---

## 3. Row Level Security (RLS) Rules

### Critical Security Policies
1. **Personal Annotation Table Protection**:
   - **`SELECT` / `INSERT` / `UPDATE` / `DELETE`**: Restricted exclusively to `auth.uid() = user_id`.
   - **Owner consistency**: Composite `(entry_id, user_id)` foreign keys and RLS checks require Notes/Quotes to match the library-entry owner.
   - **NO PUBLIC SELECT POLICY**: Under no circumstances shall public/profile visibility or a share token allow reads on `library_notes` or `library_quotes`.
2. **`user_library_entries` Table Protection**:
   - Direct table access: owner-only (`auth.uid() = user_id`), protecting the private `rating` column.
   - Public read access: only through fixed-shape `get_public_library_entries` / `get_public_shared_entry` functions that omit rating and annotations.

---

## 4. Server-Only Secrets & API Key Protection
- **Secrets List**:
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `GEMINI_API_KEY` / `OPENAI_API_KEY`
  - `GOOGLE_BOOKS_API_KEY`
- **Rule**: These credentials must remain strictly in server-side environment variables (`.env.local` / Vercel Environment Settings). They must NEVER be prefixed with `NEXT_PUBLIC_` or exposed in client bundles.

---

## 5. Shared Resource & Token Privacy
- **Share Tokens**: Generated using cryptographically strong random strings (e.g. 32-character nanoid/UUID).
- **Scope Limit**: Tokens specify exact resource boundaries (`BOOK`, `STATUS_LIST`, or `LIBRARY`).
- **Revocation**: Toggling a link inactive (`is_active = false`) immediately blocks access across all public endpoints.

---

## 6. Input Validation & Content Safety
- **Validation Library**: All API endpoint payloads and server actions validated using `zod` schemas.
- **Image Safety**: User cover uploads checked for valid MIME types (`image/jpeg`, `image/png`, `image/webp`), size limits (max 5MB), and sanitized filenames before storage in Supabase Storage buckets.
- **XSS Prevention**: Notes and Quotes are rendered as React text nodes, not interpreted as HTML or Markdown.

---

## 7. Rate Limiting & Account Deletion
- **Rate Limiting**: Applied to `/api/books/lookup`, `/api/books/cover-recognize`, and `/api/ai/*` endpoints via Vercel Edge Middleware / Redis rate limiters.
- **Account Deletion**: Executing "Delete Account" cascades across `profiles`, `user_library_entries`, `library_notes`, `library_quotes`, and sharing records without deleting canonical Works or editions.

---

## 8. Owner Library Export Boundary

- **Authentication**: `/api/library/export` obtains the current user with server-side Supabase Auth. Requests without a confirmed user return `401`; query-string owner IDs are ignored and cannot select another account.
- **Authorization**: All entry and annotation reads are filtered to the confirmed owner and run through the ordinary authenticated RLS-aware client. No service-role credential is used.
- **Private completeness**: JSON may contain the owner's private Rating, Notes, and Quotes because the file is an explicit owner download. These fields remain absent from public library/book functions and routes. CSV contains only annotation counts.
- **Explicit exclusions**: Output construction is allowlist-only and excludes every database UUID, row-owner field, share token/private share URL, session/auth token, password, API credential, environment value, metadata-enrichment evidence/provenance, provider diagnostic, and OCR/debug payload.
- **Transport/storage**: Responses are generated on demand with `private, no-store`, attachment, UTF-8, and `nosniff` headers. No export row, server file, object-storage artifact, scheduled job, or reusable download token is created.
- **Cover URLs**: Export permits only credential-free HTTPS display URLs on non-private hosts. Signed storage routes, secret-bearing query/hash values, embedded data, placeholders, and private/reserved hosts are omitted.
- **Failure isolation**: Authentication, format validation, read/serialization, and browser download failures produce bounded user-facing states without SQL, table, RPC, stack, or credential detail.

---

## 9. Owner Library Import Boundary

- **Strict contract**: Import accepts only a UTF-8 version-1 NU JSON backup up to 5 MiB/1,000 books. Zod allowlists every field and nested object, rejects dangerous object keys, inconsistent ISBNs, malformed dates/lifecycle, oversized annotations, unknown versions, and all CSV input.
- **Authentication/authorization**: Both server actions call `supabase.auth.getUser()`. Database functions derive the owner from `auth.uid()`; no uploaded/client owner ID is accepted. Public import functions are revoked from `PUBLIC`/`anon` and granted only to `authenticated`.
- **Two-step consent**: Preview resolves identity without mutation. A named confirmation dialog is required before the atomic write action; duplicate submissions are disabled.
- **Conservative persistence**: Exact ISBN or unambiguous normalized title/primary-author identity is required. Ambiguous records are review-only. Existing owner/canonical values win, arbitrary Genres are ignored, and exported sharing state/tokens cannot activate sharing.
- **Atomicity and disclosure**: The confirmed batch uses a fixed-search-path private function and transaction-scoped identity locks. Any persistence error rolls back the full batch. UI errors and results expose bounded status/counts, never SQL, internal identifiers, credentials, or tokens.

## 10. Owner Library Insights Boundary

- **Authentication**: `/library/insights` obtains the current user with server-side `supabase.auth.getUser()` and redirects unauthenticated requests to sign-in.
- **Read-only allowlist**: `getLibraryInsights(userId)` reads only owner entry status, `added_at`, and rating plus owner Category names and canonical Genre names through bounded bulk queries. It performs no insert/update/delete/RPC/provider call.
- **Private-field exclusion**: Insights never selects share tokens, sharing flags, Notes/Quotes bodies or identifiers, metadata evidence, auth/session data, page progress, timers, streaks, goals, or reading-session metrics.
- **No public expansion**: The route is inside the authenticated app layout and does not alter public share functions, public payloads, RLS, or database schema.

## 11. Owner Library Health Boundary

- **Authentication**: `/library/health` requires the server-confirmed owner session and redirects unauthenticated requests to sign-in.
- **Minimal read set**: Health uses only owner entry identity, canonical Work/author identity, preferred edition, and linked edition metadata. Notes, Quotes, share tokens, evidence, providers, OCR, and session data are excluded.
- **No destructive inference**: Findings are deterministic review signals. No delete, merge, provider/AI call, persistent finding row, cron, or background job is available from the route.
- **Preferred edition mutation**: The only resolution action is owner-scoped, same-Work validation followed by updating `preferred_edition_id`; all unrelated owner and canonical fields remain untouched.
