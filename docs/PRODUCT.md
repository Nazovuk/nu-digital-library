# Product Specification — NU Digital Library

## 1. Product Definition

NU Digital Library is a private, calm digital library for physical and digital books. It helps one owner capture a book, preserve canonical bibliographic identity, organize the collection, rediscover it later, and share only what the owner explicitly publishes.

The product is deliberately not a reading tracker, social network, ebook reader, recommendation engine, AI-summary product, or general knowledge-management tool.

## 2. Canonical V1.3 Scope

- Single-book ingestion: Barcode, Cover, Search, and Manual.
- Bookshelf batch ingestion with review and uncertainty handling.
- Canonical Work / Edition architecture with preferred-edition selection.
- Owner Library Entries and lifecycle statuses: `want_to_read`, `reading`, `read`, `to_buy`.
- Historical lifecycle dates (`started_at`, `read_at`).
- Library browsing, Smart Discovery, deterministic search, filters and sorting.
- Private owner Categories and canonical read-only Genres.
- Private Rating, Notes and Quotes.
- Bulk organization of visible owner entries.
- Explicit, evidence-gated metadata enrichment.
- Library Insights and read-only Library Health.
- Duplicate and multiple-edition review.
- Book and Library sharing through sanitized public surfaces.
- Versioned owner JSON/CSV export and conservative JSON import/restore.
- English/Turkish localization, responsive UI and accessibility foundations.

## 3. Product Principles

- **Canonical identity first:** Work identity and Edition identity are never silently confused.
- **Owner control:** Personal data and writes are owner-scoped and explicit.
- **Safe abstention:** Uncertain external matches remain reviewable rather than becoming fabricated facts.
- **Private by default:** Rating, Categories, Notes, Quotes, lifecycle and evidence stay private unless a public surface explicitly allows them.
- **Deterministic discovery:** Library search and filters do not invoke AI or external providers.
- **Minimal maintenance burden:** No background enrichment, speculative analytics or feature expansion without evidence.

## 4. Core User Jobs

1. Add one book quickly.
2. Capture many shelf books and review uncertain matches.
3. Avoid accidental duplicates.
4. Represent different editions correctly.
5. Find a book later by bibliographic or private organization fields.
6. Organize books with Categories, Genres and lifecycle status.
7. Record Rating, Notes and Quotes privately.
8. Improve weak metadata safely and understand what changed.
9. Review duplicate/edition and metadata-quality findings.
10. Share one book or the Library selectively.
11. Export and restore owner data without exposing implementation IDs or activating old sharing.

## 5. Explicit Non-Goals

- AI book summaries, AI recommendations, automatic AI categorization or generated tags.
- Social feeds, followers, comments, likes, public reviews or public ratings.
- Reading streaks, sessions, timers, goals, page progress or habit tracking.
- Ebook file storage, ebook reading or marketplace features.
- Household libraries, loan management and generic knowledge management.
- Automatic background/bulk enrichment or silent canonical replacement.

Historical AI/provider decisions remain in `docs/DECISIONS.md` as superseded history only.

## 6. Current Routes

- Auth: `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`.
- Owner Library: `/library`, `/library/[id]`, `/library/add`, `/library/add/barcode`, `/library/add/bookshelf`, `/library/add/cover`, `/library/add/manual`, `/library/add/search`.
- Owner analysis/maintenance: `/library/insights`, `/library/health`.
- Profile: `/profile`, `/profile/providers`.
- Public surfaces: `/u/[identifier]` (public Library) and `/b/[shareToken]` (shared Book).
- Owner export API: `/api/library/export`.

## 7. Privacy and Portability

Supabase Auth and RLS enforce owner boundaries. Public Book and Library functions use fixed allowlists and never expose Rating, Categories, Notes, Quotes, annotation identifiers, lifecycle-private data or enrichment evidence. JSON export is the complete owner backup; CSV is a spreadsheet summary. Import is versioned, previewed, explicitly confirmed, conservative and atomic.

## 8. Acceptance Boundary

V1.3 is product-complete with a small polish backlog. Future work requires evidence of a recurring owner problem, material core-product impact, lack of an existing adequate solution, and justified complexity. Until then the operating state is maintenance and real-usage feedback.
