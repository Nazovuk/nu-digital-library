# Delivery Roadmap — NU Digital Library

## Product State

`V1.3 PRODUCT COMPLETE WITH SMALL POLISH BACKLOG`

The approved V1.3 product is complete. The repository is now in `Maintenance / real-usage feedback`; no V1.4 milestone is currently justified.

## Completed

- Foundational Next.js App Router, Supabase Auth/Postgres/RLS, Vercel deployment and responsive design system.
- Barcode, cover, search, manual and Bookshelf ingestion with review, fallback and safe abstention.
- Canonical Work/Edition identity, owner Library Entries, preferred editions and lifecycle dates.
- Library browsing, deterministic Smart Discovery, URL-stable filters, sorting and bulk organization.
- Private Categories, canonical Genres, Rating, Notes and Quotes.
- Book and Library sharing with sanitized public payloads.
- Explicit metadata enrichment with evidence and controlled Genre mapping.
- Library Insights, Library Health, duplicate review and metadata-quality loop.
- Versioned owner JSON/CSV export and previewed, conservative, atomic JSON restore.
- V1.3 completion refinements: contextual filters, Insights composition, Health navigation, metadata handoff and contextual Category management.

## Current Operating Mode

Maintenance work is limited to security/dependency updates, provider compatibility, production monitoring, bug fixes, small UX corrections, documentation consistency and evidence-based scale profiling.

Priority order:

1. Recover legitimate authenticated production browser qualification.
2. Monitor production health and provider compatibility.
3. Apply security and dependency maintenance.
4. Collect real owner feedback.
5. Profile Library scale only when real usage justifies it.

## Deferred — Evidence Required

These are not committed V1.4 work:

- Annotation-content search.
- External library imports such as Goodreads or Calibre.
- Offline/PWA enhancements.
- Shelf/location tracking.
- Loan tracking.
- Broader analytics or other organization extensions.

A deferred idea requires a recurring owner problem, material core-product impact, a demonstrated gap in the current product, and justified complexity before scheduling.

## Out of Scope

Do not build a reading tracker, social network, ebook reader, marketplace, household library, AI-summary/recommendation product, public review system, streak/goal system, page-progress workflow or automatic background enrichment.

Historical phase descriptions from the original bootstrap roadmap are retained only in Git history; this document is the current roadmap authority.
