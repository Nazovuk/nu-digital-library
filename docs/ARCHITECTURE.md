# Architecture Specification — NU Digital Library

## 1. System Boundary

NU Digital Library is a Next.js App Router application deployed to Vercel. Supabase provides PostgreSQL, Auth, Storage and RLS. The application is server-component-first, with client components only where camera, form, dialog or interactive discovery behavior requires browser state.

```text
Browser
  ├─ authenticated App Router pages and client interactions
  └─ public fixed-shape Book/Library pages
        │
Next.js server components, server actions and route handlers
  ├─ owner-scoped queries and writes
  ├─ deterministic ingestion/provider adapters
  ├─ explicit metadata enrichment boundary
  ├─ export/import contracts
  └─ sanitized public RPC/query boundaries
        │
Supabase PostgreSQL/Auth/Storage       External bibliographic providers
  ├─ Work/Edition catalogue             ├─ Google Books
  ├─ owner Library Entries              ├─ Open Library
  ├─ Categories/Genres                  └─ optional configured ISBNdb
  ├─ personal annotations
  └─ RLS and atomic RPC boundaries
```

## 2. Application Structure

- `src/app/(app)` owns authenticated Library and Profile surfaces.
- `src/app/(auth)` owns sign-in, sign-up and password flows.
- `src/app/library/[id]` is the owner Book Detail route.
- `src/app/api/library/export` is the authenticated on-request export route.
- `/u/[identifier]` is the public Library surface; `/b/[shareToken]` is the public Book surface.
- `src/lib/queries` contains server-owned read models.
- `src/lib/actions` contains authenticated owner mutations.
- `src/lib/services` contains provider, ingestion, normalization, cover and enrichment boundaries.
- `src/components/ui` contains reusable accessible primitives; product components compose them without changing domain contracts.

## 3. Canonical Data Model

- `works` represent intellectual identity.
- `books` represent Editions and reference one Work.
- `user_library_entries` represent an owner's relationship to a Work and preferred Edition.
- `library_categories` and `user_library_entry_categories` are private owner organization.
- `genres` and `work_genres` are canonical, system-managed discovery metadata.
- Rating is on the owner Library Entry; Notes and Quotes are separate owner-private tables.
- Sharing is exposed only through fixed-shape public functions that omit private fields.
- `metadata_enrichment_evidence` is append-only and service-private.

## 4. Read and Write Boundaries

Library discovery, Insights, Health and export use owner-scoped queries with batched relation reads. The Library query applies deterministic status, Category, Genre, Rating, annotation-existence, text and sort rules before rendering; the client does not reimplement discovery rules.

Owner writes are authenticated server actions or atomic RPCs. Enrichment is explicit and field-aware. Import is versioned, previewed, explicitly confirmed and atomic. No background job silently changes canonical or personal data.

## 5. Ingestion and Metadata

Add Book supports Barcode, Cover, Search, Manual and Bookshelf methods. External candidates are revalidated before persistence; uncertain records fall back to review or manual entry. The metadata-quality loop is:

`ingest → canonical metadata → Health finding → Book Detail → explicit Improve Metadata → recomputed Health`

Enrichment never changes title, author, ISBN, Work, preferred Edition or personal fields. Controlled Genres are attached to Work identity.

## 6. Privacy and Public Surfaces

Supabase Auth and RLS enforce owner access. Public Book and Library reads use allowlisted fixed shapes. Rating, Categories, Notes, Quotes, lifecycle-private data, provider diagnostics and enrichment evidence are not public. Share tokens are owner-controlled and revocable.

## 7. Route Inventory

- Auth: `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`.
- Owner: `/library`, `/library/[id]`, `/library/add`, `/library/add/barcode`, `/library/add/bookshelf`, `/library/add/cover`, `/library/add/manual`, `/library/add/search`, `/library/insights`, `/library/health`, `/profile`, `/profile/providers`.
- Public: `/u/[identifier]`, `/b/[shareToken]`.
- API: `/api/health`, `/api/library/export`.

## 8. Non-Architecture

There is no committed AI-summary/recommendation layer, `/discover` route, `/book/[id]` route, service-worker/offline architecture, background enrichment worker or social graph. Older references to those systems are historical/superseded and are not implementation guidance.
