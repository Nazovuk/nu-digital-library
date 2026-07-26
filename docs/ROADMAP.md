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
- **Objective**: Implement single private notes editor per book and tokenized public sharing controls for books, lists, and profiles.
- **Deliverables**:
  - Auto-saving private Markdown notes component on `/book/[id]`.
  - Share modal for generating public tokens.
  - `/share/[token]` public read-only views for books, lists, or profiles.
  - Strict Note Shielding RLS verification (notes NEVER exposed in public shares).
- **Dependencies**: Phase 6 complete.
- **Acceptance Criteria**: User can write private notes; public share links render clean shelves without personal notes.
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
- **Acceptance Criteria**: App is installable as PWA, meets performance benchmarks, passes test suite, deployed live.
