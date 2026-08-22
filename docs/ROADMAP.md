# Delivery Roadmap — NU Digital Library

## Phase Overview

```
Phase 0: Product & Architecture Specs ───► [COMPLETED]
Phase 1: Foundation & Cloud Setup ──────► [NEXT]
Phase 2: Authentication & Profiles
Phase 3: Core Library Management
Phase 4: Metadata API Integrations
Phase 5: Barcode & Cover Scanner
Phase 6: AI Enrichment & Recommendations
Phase 7: Personal Notes & Selective Sharing
Phase 8: PWA, Hardening & Production Release
```

---

## Phase 0 — Specifications (COMPLETED)
- **Objective**: Establish product boundaries, screen specs, technical architecture, database schema, design system, and agent rules.
- **Deliverables**: Comprehensive `docs/` suite, `AGENTS.md`, `README.md`, `.env.example`, `.gitignore`.
- **Dependencies**: None.
- **Acceptance Criteria**: All 16 specification files created without application code or cloud project creation.
- **Explicit Non-Goals**: No Next.js initialisation, no dependency installs, no cloud provisioning.

---

## Phase 1 — Foundation & Cloud Integrations
- **Objective**: Initialize Next.js project codebase, Tailwind CSS design system tokens, Supabase project connection, and base repository configuration.
- **Deliverables**:
  - Next.js (App Router) project structure.
  - Tailwind CSS & Radix/shadcn component base setup.
  - Supabase client/server helper configuration (`@supabase/ssr`).
  - Base database migration script execution.
- **Dependencies**: Phase 0 completed.
- **Acceptance Criteria**: Clean project compilation, database schema deployed to Supabase, local environment running.
- **Explicit Non-Goals**: No auth flows, no scanning UI, no AI integration yet.

---

## Phase 2 — Authentication & Profiles
- **Objective**: Implement secure user sign-up, sign-in, session management, and profile settings.
- **Deliverables**:
  - `/auth` screen with email/password and OAuth support.
  - `/profile` basic settings screen.
  - Supabase auth middleware protecting routes (`/home`, `/library`, `/add`, `/profile`).
- **Dependencies**: Phase 1 foundation.
- **Acceptance Criteria**: Users can register, log in, persist sessions, update profile details, and log out.
- **Explicit Non-Goals**: Book ingestion or library views.

---

## Phase 3 — Core Library Management
- **Objective**: Build visual library views, manual book addition, and single-status management.
- **Deliverables**:
  - `/home` dashboard with Currently Reading, Recently Added, and Want to Read sections.
  - `/library` grid view with status tabs (`All`, `Read`, `Reading`, `Want to Read`), sorting, and text filtering.
  - `/add/manual` fallback book entry form.
  - Status toggle component (`Read`, `Reading`, `Want to Read`).
- **Dependencies**: Phase 2 auth.
- **Acceptance Criteria**: User can manually add a book, switch status, filter shelf, and view book cards in responsive grid.
- **Explicit Non-Goals**: Camera barcode/cover scanning, external API auto-fetch, AI summaries.

---

## Phase 4 — Book Metadata Integrations
- **Objective**: Integrate Google Books API (primary) and Open Library API (fallback) for instant title/author search and auto-metadata retrieval.
- **Deliverables**:
  - `/api/books/lookup` and `/api/books/search` server routes.
  - `/add/search` live search screen with debounced input and auto-complete results.
  - Duplicate book entry detection modal.
- **Dependencies**: Phase 3 library core.
- **Acceptance Criteria**: Searching title/author fetches cover, authors, publisher, year, ISBN automatically; selecting result adds book to user shelf.
- **Explicit Non-Goals**: Camera scanning, AI generation.

---

## Phase 5 — Barcode & Cover Scanning
- **Objective**: Enable multi-modal acquisition via camera barcode scan and cover image recognition.
- **Deliverables**:
  - `/add/scan-barcode` screen utilizing camera feed and barcode detection library.
  - `/add/scan-cover` screen supporting photo capture and OCR/vision processing.
  - Camera permission handling and error fallbacks.
- **Dependencies**: Phase 4 metadata lookup API.
- **Acceptance Criteria**: Scanning a physical book barcode resolves ISBN and presents addition drawer in under 3 seconds on mobile.
- **Explicit Non-Goals**: AI summaries, social sharing.

---

## Phase 6 — AI Summaries, Categorization & Recommendations
- **Objective**: Abstract server-side AI provider service for categorizing books, generating spoiler-free summaries, and recommending similar titles with rationale.
- **Deliverables**:
  - Server-side `AIService` adapter.
  - Automated category, subcategory, and tag generator on book addition.
  - Concise spoiler-free AI summary section on Book Details screen (`/book/[id]`).
  - `/discover` screen and book detail recommendation carousel with short "Why Recommended" rationale.
- **Dependencies**: Phase 4 & 5 book metadata.
- **Acceptance Criteria**: Books receive AI classification and summary; fiction summaries remain spoiler-free; recommendations include concise rationale.
- **Explicit Non-Goals**: Public notes sharing.

---

## Phase 7 — Personal Notes & Selective Sharing
- **Objective**: Implement an owner-private personal book layer and tokenized public sharing controls for books, lists, and profiles.
- **Deliverables**:
  - Optional private 1–5 rating plus multiple plain-text Notes and Quotes on `/library/[id]`.
  - Share modal for generating public tokens.
  - `/share/[token]` public read-only views for books, lists, or profiles.
  - Strict personal-layer RLS and sanitized share functions (rating/notes/quotes NEVER exposed in public shares).
- **Dependencies**: Phase 6 complete.
- **Acceptance Criteria**: User can set/clear a private rating and CRUD private Notes/Quotes; public share links render clean shelves without personal annotations.
- **Explicit Non-Goals**: Gamification, habit tracking, public reviews.

---

## Phase 8 — PWA, Hardening & Production Release
- **Objective**: Enable PWA installation, comprehensive accessibility auditing, test coverage verification, performance optimization, and Vercel production deployment.
- **Deliverables**:
  - Web App Manifest (`manifest.json`) and service worker offline caching shell.
  - End-to-end test suite execution (Playwright / Cypress).
  - Lighthouse performance & accessibility score > 90.
  - Production Vercel deployment and domain linkage.
- **Dependencies**: Phases 1 through 7 complete.
---

## Personal Book Collections (`Collections` / `Koleksiyonlar`) — Planned Organizational Feature
- **Status**: Documented Architectural Feature (Requires Product-Owner Prioritization Before Scheduling)
- **Scope & Core Philosophy**: Allows users to group books into custom personal shelves (e.g., "Favorite Sci-Fi", "Summer 2026", "Work Reference") without social overhead or gamification.

### 1. Data Model & Entity Specifications
- **`user_book_collections` Table**:
  - `id`: UUID (Primary Key)
  - `user_id`: UUID (Foreign Key -> `profiles.id` ON DELETE CASCADE)
  - `name`: TEXT NOT NULL
  - `description`: TEXT NULL
  - `color`: TEXT NULL
  - `created_at`: TIMESTAMPTZ DEFAULT NOW()
  - `updated_at`: TIMESTAMPTZ DEFAULT NOW()
  - **Constraint**: `UNIQUE(user_id, lower(name))` — prevents duplicate collection names for a single user.

- **`user_book_collection_items` Table**:
  - `id`: UUID (Primary Key)
  - `collection_id`: UUID (Foreign Key -> `user_book_collections.id` ON DELETE CASCADE)
  - `entry_id`: UUID (Foreign Key -> `user_library_entries.id` ON DELETE CASCADE)
  - `added_at`: TIMESTAMPTZ DEFAULT NOW()
  - **Constraint**: `UNIQUE(collection_id, entry_id)` — prevents duplicate entry membership within the same collection.

### 2. Operational & Integrity Rules
- **Non-Destructive Deletion**: Deleting a collection deletes only rows in `user_book_collections` and `user_book_collection_items`. The underlying books and user library entries are preserved intact.
- **Automatic Membership Cleanup**: Deleting a `user_library_entry` automatically cascades and deletes all associated collection item links in `user_book_collection_items`.
- **Orthogonal to Reading Status**: Collections do NOT replace or alter `Read`, `Reading`, or `Want to Read` statuses. A book has exactly one reading status and zero or more collection memberships.
- **Strict Row-Level Security (RLS)**: RLS policies enforce `auth.uid() == user_id` for all CRUD operations on collections and collection items, preventing cross-user reads or mutations.

### 3. Planned UI & User Flows
- **Navigation & Overview**: `/library/collections` overview screen displaying user collections with book counts.
- **Collection Detail**: `/library/collections/[id]` dedicated grid view of books within the collection.
- **Management Controls**: Create Collection, Rename, Delete Collection, and Add/Remove books.
- **Book Detail Integration**: `<AddToCollectionModal>` drawer on `/library/[id]` allowing fast toggle of collection memberships.
- **Library Filter Integration**: Collection filter dropdown on `/library` complementing status filters.
- **Localization**: Full English (`Collections`, `Add to Collection`, `Create Collection`) and Turkish (`Koleksiyonlar`, `Koleksiyona Ekle`, `Koleksiyon Oluştur`) dictionaries.

### 4. Non-Goals & Product Boundaries
- Collections MUST NOT become social Goodreads shelves, public lists, public/global ratings, reviews, reading goals, or habit progress tracking.

> **Prioritization Note**: Implementation of Personal Book Collections and AI Summaries (Phase 5) requires explicit Product Owner approval before work commences. Neither feature is initiated in this emergency repair.
