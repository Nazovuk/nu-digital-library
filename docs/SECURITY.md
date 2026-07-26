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
- **User Ownership**: All user library records (`user_library_entries`), custom books, and notes (`user_notes`) are strictly bound to `auth.uid()`.
- **Identity Isolation**: A user can never read, modify, or delete another user's library items unless explicitly exposed through an active public share token.

---

## 3. Row Level Security (RLS) Rules

### Critical Security Policies
1. **`user_notes` Table Protection**:
   - **`SELECT` / `INSERT` / `UPDATE` / `DELETE`**: Restricted exclusively to `auth.uid() = user_id`.
   - **NO PUBLIC SELECT POLICY**: Under no circumstances shall an RLS policy allow public reads on `user_notes`, even when associated with a shared library token or public profile.
2. **`user_library_entries` Table Protection**:
   - Owner access: `auth.uid() = user_id`.
   - Public read access: Permitted ONLY IF the entry belongs to a profile where `is_public = true` OR matches an active token in `shared_links`.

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
- **XSS Prevention**: Markdown rendering for notes sanitized using `DOMPurify` / `rehype-sanitize`.

---

## 7. Rate Limiting & Account Deletion
- **Rate Limiting**: Applied to `/api/books/lookup`, `/api/books/cover-recognize`, and `/api/ai/*` endpoints via Vercel Edge Middleware / Redis rate limiters.
- **Account Deletion**: Executing "Delete Account" triggers cascading deletion (`ON DELETE CASCADE`) across `profiles`, `user_library_entries`, `user_notes`, and `shared_links`.
