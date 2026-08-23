# Product Specification — NU Digital Library

## 1. Product Vision
**NU Digital Library** is an AI-assisted personal digital library designed to record, organise, and help users rediscover the books they have read, are reading, or want to read.

Unlike complex social cataloging platforms or reading habit trackers, NU Digital Library focuses on effortless collection management with near-zero manual data entry. It transforms raw bibliographic data and personal shelf management into a beautiful, visual, book-cover-centered experience powered by intelligent categorization and concise AI insights.

Optional supporting attribution: *by Nazov Ventures* (kept subtle and secondary in branding).

---

## 2. Target Users
- **Avid Readers**: Individuals who want a clean, aesthetic personal shelf to keep track of their read, active, and wishlist books without the social noise of Goodreads.
- **Visual Collectors**: Users who appreciate book cover art and visual bookshelf presentation.
- **Casual & Intentional Readers**: People who want to log books instantly (via barcode or cover scan) and retrieve quick AI summaries or personalized recommendations without manual tag entry or habit tracking guilt.

---

## 3. Primary Value Proposition
- **Near-Zero Manual Data Entry**: Multi-modal acquisition via barcode scan, cover camera scan, or auto-complete search instantly fetches all verified metadata.
- **Visual-First Bookshelf**: Clean, uncluttered layout centered around book covers rather than dense textual tables or chart-heavy dashboards.
- **Privacy & Simplicity**: Strictly single-user personal library model with optional, controlled link-sharing. Personal ratings, notes, and quotes remain private and are completely omitted from public links.
- **Intelligent Contextual Enrichment**: AI automatically categorizes, tags, summarizes (spoiler-free for fiction), and recommends related books with concise rationale.

---

## 4. Exact MVP Scope
1. **Authentication & Profile**: Account creation, authentication, basic profile management, and privacy control settings.
2. **Multi-Modal Book Ingestion**:
   - Camera ISBN/barcode scanner.
   - Camera cover scanner (assisted by optical recognition and search).
   - Instant search by title or author via Google Books API (with Open Library fallback).
   - Manual fallback entry form (used only when no external match exists).
3. **Automated Metadata Retrieval**: Title, author(s), high-resolution cover image, description, ISBN, publication year, language, and publisher.
4. **Automated Classification**: Main category assignment, optional subcategory, and useful AI-generated topic tags.
5. **Single-Status Workflow**: Books are explicitly assigned to exactly one status: `Read`, `Reading`, or `Want to Read`.
6. **Read Date Historical Timestamp (`read_at`)**:
   - Books with status `Read` may have a `read_at` date.
   - When added directly with status `Read`, `read_at` automatically defaults to the addition date without forcing manual input.
   - The user may later manually edit and save the date (date-only, no time).
   - Changing status away from `Read` preserves historical `read_at` data; returning to `Read` reuses existing `read_at`.
   - Shown only for `Read` books with locale-aware formatting (`en` and `tr`).
   - *Note*: Specification & database model updated in Phase 2; actual CRUD behavior implemented in Phase 3.
7. **Visual Library View & Smart Discovery**: Cover-first grid supporting deterministic search across title, subtitle, author, ISBN, publisher, private Category, and canonical Genre; AND-composed status, Category, Genre, private Rating, Has Notes, and Has Quotes filters; stable URL state; and sorting (`Recently Added`, `Title`, `Author`, `Publication Year`). Default Library search is database/local driven and never invokes AI or metadata providers.
8. **Book Details & AI Summary**: Comprehensive metadata display with concise AI-generated summary (spoiler-free by default for fiction).
9. **Personal Book Layer**: An optional 1–5 rating plus zero or more plain-text notes and saved quotes per library entry, strictly owner-private.
10. **AI Recommendations**: Similar-book recommendations with brief explanations of why each book was suggested, plus list of other works by the same author.
11. **Controlled Sharing**: Tokenized public link generation for an individual book, a status list, or a full public profile. Personal ratings, notes, quotes, and their identifiers are strictly excluded from shared payloads.
12. **Responsive Web & PWA**: Seamless operation across desktop and mobile devices with PWA installation support.
13. **Internationalization**: System localization for English (`en`) and Turkish (`tr`).
14. **Explicit Canonical Metadata Enrichment**: From an owned Book Detail, the user may request a safe metadata check that fills only reliable missing/weak bibliographic fields and deterministically supported canonical Genres. It preserves the physical edition, never fabricates a description or Genre, performs no background crawl, and truthfully distinguishes an update, no reliable improvement, and provider unavailability.
15. **Bulk Library Organization**: From the owner Library, selection operates on visible `user_library_entries` results. The owner may idempotently add/remove a personal Category, change reading status, or confirm removal from My Library for up to 100 selected entries in one atomic action. Search/filter/sort changes clear selection; canonical Works/editions, Genres, metadata evidence, sharing, Rating, Notes, and Quotes are not bulk-editable.

---

## 5. Explicit Non-Goals (Non-Negotiable Rules)
- **NO Habit/Productivity Tracking**: No reading speed metrics, daily page counters, or reading time logs.
- **NO Page Progress**: No "page 142 of 350" progress bars or percentage trackers.
- **NO Reading Session Logs**: No calendar reading-session logs, reading start-date tracking, or finish-date workflows (simple historical `read_at` date timestamp only).
- **NO Public Rating/Review System**: A private 1–5 owner rating is allowed; no global averages, public ratings, social reactions, or public text reviews.
- **NO Reading Goals or Gamification**: No yearly goal badges, reading streaks, challenges, or points.
- **NO Social Network Features**: No direct messaging, user follow graphs, activity feeds, comments, or public likes.
- **NO Unnecessary Manual Form Fields**: Metadata must be retrieved automatically whenever possible.
- **NO Default Public Exposure**: All shelves and notes are private until explicitly published via share links.

---

## 6. Functional Requirements Matrix

| ID | Module | Requirement | Priority |
|---|---|---|---|
| FR-01 | Auth | User sign up, login, logout, and password management via Supabase Auth | MVP |
| FR-02 | Ingestion | Scan barcode/ISBN using device camera and fetch metadata | MVP |
| FR-03 | Ingestion | Scan cover image using device camera and match via vision/OCR | MVP |
| FR-04 | Ingestion | Search books by title or author with live suggestions | MVP |
| FR-05 | Ingestion | Provide manual fallback input form for unlisted titles | MVP |
| FR-06 | Metadata | Automatically populate title, author, cover, description, ISBN, year, publisher, language | MVP |
| FR-07 | Status | Assign one status (`Read`, `Reading`, `Want to Read`) and switch statuses instantly | MVP |
| FR-07b | Read Date | Optional historical `read_at` date for `Read` books with auto-default and edit support | MVP (Phase 3) |
| FR-08 | AI | Generate main category, optional subcategory, and 3-5 topic tags | MVP |
| FR-09 | AI | Generate concise, spoiler-free book summary (fiction spoiler flag respected) | MVP |
| FR-10 | AI | Generate 3-5 similar book recommendations with concise justification | MVP |
| FR-11 | Library | Render visual grid view sorted/filtered by status, category, author, year, date added | MVP |
| FR-12 | Personal Layer | Provide owner-private 1–5 rating, multiple notes, and multiple quotes per user library item | MVP |
| FR-13 | Sharing | Generate read-only public share links for single books, lists, or profiles | MVP |
| FR-14 | PWA | Support offline shell, install prompt, and responsive viewport sizing | MVP |
| FR-15 | i18n | System localization for English and Turkish | MVP |
| FR-16 | Metadata Quality | Explicit owner-triggered, provenance-aware enrichment that preserves Work/Edition identity and maps trusted provider subjects to controlled canonical Genres without AI | V1.2D |
| FR-17 | Library Organization | Select up to 100 visible personal Library Entries and atomically add/remove a Category, change status, or confirm personal-entry removal without canonical metadata mutation | V1.2E |
| FR-18 | Data Ownership | Let the authenticated owner download a versioned complete-library JSON backup and a spreadsheet-friendly CSV summary without internal IDs, tokens, evidence, or public annotation exposure | V1.2F |
| FR-19 | Data Restore | Let the authenticated owner strictly validate, preview, confirm, and idempotently import a version-1 NU Digital Library JSON backup while preserving canonical identity, owner data, privacy, and ambiguous-item review | V1.2G |
| FR-20 | Library Insights | Provide an authenticated, read-only `/library/insights` dashboard using owner library status, rating, `added_at`, personal Category, and canonical Genre data without page/session metrics or private annotation bodies | V1.3A |

---

## 7. Privacy Model
- **Default State**: All user data, shelf lists, personal ratings, notes, and quotes are strictly private to the authenticated user account (`auth.uid()`).
- **Selective Sharing**: Users can explicitly generate public share tokens for:
  1. A single book entry.
  2. A status-filtered shelf view (e.g., "My Reading List").
  3. A full public library profile view.
- **Annotation Shielding**: Personal ratings, notes, quotes, and their internal identifiers are *never* exposed in public API endpoints, sanitized share functions, or shared UI views.
- **Owner Export**: An authenticated owner may explicitly download library content through a private, on-request export. JSON contains the complete personal library contract, including Notes and Quotes; CSV contains counts only. Neither format contains account/profile history, database UUIDs, share tokens, credentials, sessions, provider diagnostics, or enrichment evidence.
- **Owner Restore**: Import accepts only the version-1 NU JSON backup, previews without writes, and requires explicit confirmation. Exact canonical ISBN and deterministic no-ISBN title/author matches are reused; ambiguous items are skipped for review. Existing owner data wins, missing personal Categories/Notes/Quotes merge idempotently, imported sharing never activates, and uploaded Genre names never extend the canonical vocabulary.

---

## 8. Success Criteria
- **Ingestion Speed**: Over 90% of book additions completed within 3 clicks or under 5 seconds via search/scan.
- **Data Accuracy**: Bibliographic metadata sourced accurately from Google Books / Open Library without AI hallucination of factual fields.
- **Aesthetic Excellence**: High visual feedback on book cover display across all viewports without broken image placeholders.
- **Zero Gamification Fatigue**: High user satisfaction driven by calm, focused cataloging without intrusive notifications or goal pressure.

---

## 9. Product Constraints
- Web application built with Next.js App Router, deployed to Vercel.
- Database, Auth, Storage provided exclusively by Supabase.
- Primary metadata from Google Books API with Open Library fallback.
- No external CMS (Sanity) or background worker server (Render) required for MVP.

### V1.2D metadata-quality boundary

### V1.3A.1 library discovery and insights refinement

- Filters are contextual: the Library toolbar opens a compact anchored popover on desktop/tablet and a bottom-safe dialog on narrow mobile screens. Existing URL state, structured-filter AND semantics, chips, and Manage Categories remain authoritative.
- Insights is a read-only composition view. One status donut/ring and a textual legend carry the status distribution; Average Rating and Rated Books are the only secondary KPI cards. Growth, rating distribution, Categories, and Genres remain compact supporting panels.
- The dashboard does not expose page/session metrics, private annotation bodies, AI/provider analysis, or any new persistence surface.

### V1.3B library health and duplicate review

- `/library/health` is an authenticated owner review surface beside the Library controls; it has no permanent warning banner.
- Findings are deterministic and conservative: validated ISBN/Work identity can create an exact review, matching normalized title plus primary author across different Works creates only a possible review, and multiple editions are informational.
- Malformed ISBNs and same-title/different-author records never become exact duplicate claims. Findings expose owner-facing explanations and entry links, not UUIDs or implementation terms.
- Resolution is explicit and reversible in scope: the owner may choose a linked preferred edition; no automatic delete, canonical merge, duplicate scan write, provider lookup, or AI analysis occurs.

### V1.3B.1 library health information architecture

- Library Health is a maintenance/data-quality capability, not a routine browsing action. Its primary Library button is removed.
- Profile Settings provides the sole discoverability entry point, positioned after Library Sharing and before Your Data. The card links to the existing `/library/health` route without duplicating its result or query.

- Post-ingestion enrichment is explicit and owner-triggered; it is not a replacement ingestion flow or a bulk/background process.
- Google Books, Open Library, and optional configured ISBNdb are the only evidence providers. Physical ISBN, Work, preferred edition, confirmed identity, user/valid covers, Categories, personal annotations, lifecycle, and sharing are never overwritten by this path.
- Descriptions are accepted only as genuine provider text. Genre classification uses deterministic controlled mappings from provider subjects; no LLM, embeddings, generated summary, scraping, or arbitrary taxonomy insertion participates.
- Canonical metadata and Genres may flow to existing approved public book surfaces. Enrichment evidence, Rating, Categories, Notes, Quotes, and private lifecycle data remain private.

### V1.3C metadata quality and completion

- Health is a read-only quality report. Each metadata finding lists exact missing or weak canonical fields; it does not inspect or expose personal Categories, Rating, Notes, Quotes, sharing, provider evidence, or session data.
- The only repair handoff is `Review book` to the existing Book Detail metadata disclosure. `?focus=metadata` may open that disclosure, but enrichment remains an explicit owner click with duplicate-submit protection and field-level committed results.
- Cover, Subtitle, Description, Publisher, Publication year, Language, and controlled canonical Genre may be recoverable through V1.2D. Missing ISBN and Author are identity-review findings and are never presented as guaranteed repair operations.
- No bulk/background/AI cleanup, scheduled job, second enrichment engine, silent replacement, migration, or new persistence surface is part of this milestone.

### V1.3C.1 contextual Category management

- Book Detail provides a secondary `Manage` entry point to the existing Category Manager. It does not create a second Category-management architecture.
- Chip removal means unassign this Category from this book only. Rename changes the owner Category name across every assigned book. Delete removes the owner Category and its assignments only; books, Works, Editions, Notes, Quotes, Rating, lifecycle, sharing, and Genres remain intact.
- Category deletion requires explicit confirmation with the current assignment count and a clear no-book-deletion warning. Create-and-assign remains available directly from Book Detail.
