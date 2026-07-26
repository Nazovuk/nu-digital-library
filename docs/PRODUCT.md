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
- **Privacy & Simplicity**: Strictly single-user personal library model with optional, controlled link-sharing. Personal notes remain private by default and are completely omitted from public links.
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
6. **Visual Library View**: Grid/Bookshelf view supporting status filters (`All`, `Read`, `Reading`, `Want to Read`), category/author filters, and sorting (`Recently Added`, `Title`, `Author`, `Publication Year`).
7. **Book Details & AI Summary**: Comprehensive metadata display with concise AI-generated summary (spoiler-free by default for fiction).
8. **Optional Personal Notes**: A single optional Markdown/plain text personal notes area per book, strictly private by default.
9. **AI Recommendations**: Similar-book recommendations with brief explanations of why each book was suggested, plus list of other works by the same author.
10. **Controlled Sharing**: Tokenized public link generation for an individual book, a status list, or a full public profile. Personal notes are strictly excluded from shared payloads.
11. **Responsive Web & PWA**: Seamless operation across desktop and mobile devices with PWA installation support.
12. **Internationalization Readiness**: Architectural architecture ready for multi-language support (starting with English `en` and Turkish `tr`).

---

## 5. Explicit Non-Goals (Non-Negotiable Rules)
- **NO Habit/Productivity Tracking**: No reading speed metrics, daily page counters, or reading time logs.
- **NO Page Progress**: No "page 142 of 350" progress bars or percentage trackers.
- **NO Start or Finish Dates**: No reading logs tied to calendar start/end timestamps.
- **NO Ratings or Reviews**: No 5-star ratings or public text reviews.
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
| FR-08 | AI | Generate main category, optional subcategory, and 3-5 topic tags | MVP |
| FR-09 | AI | Generate concise, spoiler-free book summary (fiction spoiler flag respected) | MVP |
| FR-10 | AI | Generate 3-5 similar book recommendations with concise justification | MVP |
| FR-11 | Library | Render visual grid view sorted/filtered by status, category, author, year, date added | MVP |
| FR-12 | Notes | Provide private personal notes text area per user library item | MVP |
| FR-13 | Sharing | Generate read-only public share links for single books, lists, or profiles | MVP |
| FR-14 | PWA | Support offline shell, install prompt, and responsive viewport sizing | MVP |
| FR-15 | i18n | System localization architecture ready for English and Turkish | Post-MVP Enablement |

---

## 7. Privacy Model
- **Default State**: All user data, shelf lists, and personal notes are strictly private to the authenticated user account (`auth.uid()`).
- **Selective Sharing**: Users can explicitly generate public share tokens for:
  1. A single book entry.
  2. A status-filtered shelf view (e.g., "My Reading List").
  3. A full public library profile view.
- **Note Shielding**: Personal notes are *never* exposed in public API endpoints, database views for public tokens, or shared UI views under any circumstance.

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
