# User Flows — NU Digital Library V1.3

## 1. Add One Book

`Add Book → method → identify → review/confirm → Library`

Methods are Barcode, Cover, Search and Manual. A candidate is revalidated before persistence. Duplicate or uncertain matches remain reviewable; manual entry is the safe fallback. The owner selects one lifecycle status and may later update it.

## 2. Bookshelf Capture

`Bookshelf photo → identify spines → review uncertain results → select → batch add`

The review surface shows candidate quality, duplicate state, cover state and status. Uncertain or rejected spines are not silently inserted.

## 3. Library Discovery

`Library → status/search/filter/sort → Book Detail`

Search is deterministic across title, subtitle, author, ISBN, publisher, private Category and canonical Genre. Filters compose with AND semantics and remain in stable URL state. The server-owned result is the only rendered collection.

## 4. Personal Book Layer

`Book Detail → status/lifecycle → Rating/Categories/Notes/Quotes`

Rating, Categories, Notes and Quotes belong to the owner's Library Entry. Notes and Quotes are explicitly private and are never loaded into public surfaces.

## 5. Category Management

`Book Detail or Library → Manage Categories → create/assign/unassign/rename/delete`

Unassigning a Category from one book removes only that junction. Renaming changes the owner Category name across its assignments. Deleting a Category removes the Category and its assignments only; it never deletes a book, Work, Edition, Rating, Note, Quote, lifecycle value or share state.

## 6. Insights

`Library → Insights`

Insights is an authenticated, read-only composition view covering status distribution, rating summary, growth, Categories and canonical Genres. It does not expose annotation bodies, provider data or session metrics.

## 7. Metadata Quality

`Profile → Library Health → metadata finding → Review Book → Improve Metadata → Health recomputes`

Health identifies exact missing or weak canonical fields. Review opens Book Detail with the metadata disclosure; enrichment remains an explicit owner action and reports committed fields or a truthful no-improvement/provider-unavailable result.

## 8. Duplicate and Edition Review

`Profile → Library Health → review finding → Book Detail → Editions → Set preferred edition`

Exact identity findings, possible duplicate findings and multiple-edition information are explained before any action. Preferred-edition changes are owner-scoped and preserve the Work and personal layer.

## 9. Sharing

### Book sharing

`Book Detail → Share Book → generate/copy/revoke link`

The public Book surface contains only the approved bibliographic payload.

### Library sharing

`Profile → Library Sharing → enable/copy/revoke`

The public Library surface is read-only and sanitized. Private Categories, Rating, Notes, Quotes and lifecycle-private data remain excluded.

## 10. Backup and Restore

`Profile → Export → JSON/CSV → Import → validate/preview → explicit restore`

JSON is the versioned owner backup; CSV is a summary. Import is authenticated, bounded, conservative, idempotent and atomic. Ambiguous records remain review-only and exported sharing never reactivates.

## 11. Failure and Empty States

- Camera denial or unavailable providers lead to Search or Manual fallback.
- Unresolved candidates are shown as unresolved; fabricated metadata is not created.
- Filtered no-results is distinct from an empty Library.
- Health can show a healthy state when no findings exist.
- Import validation and persistence failures are bounded and non-technical.

## 12. Out of Scope

There are no current flows for AI summaries/recommendations, reading sessions/progress/goals, social activity, ebook reading/storage, background enrichment, `/discover` or `/book/[id]`. Those names may appear only in historical decision context.
