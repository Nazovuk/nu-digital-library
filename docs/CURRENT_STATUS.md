# CURRENT STATUS — NU Digital Library

**Last Updated**: 2026-08-08  
**Current Phase**: Phase 4 (ISBN Provenance & Physical Edition Persistence Hardened)  
**Production Deployment**: Live on Vercel (`https://nu-digital-library-iia1j5tw1-nazovuks-projects.vercel.app` -> `nu-digital-library.vercel.app`)  
**Production Commit**: `7dc5a4b` (Main branch, green CI run `31278745872`)

---

## Completed Work & Verification

1. **Book Detail Contract Standardization**:
   - Single standard contract for `/library/[id]` and public shared book view `/b/[shareToken]`.
   - Core Metadata card: Publisher, Publication Year, Language, Primary ISBN-13/10. Standard field order across all books.
   - Missing fields omitted gracefully without showing "N/A" or "Publisher N/A".
   - Language codes mapped to human-readable localized names (`eng` -> `English`/`İngilizce`, `tur` -> `Türkçe`, `spa` -> `İspanyolca`).
2. **Linked Edition Deduplication**:
   - `getLibraryEntryDetail` deduplicates linked `books` rows by ISBN and composite metadata key.
   - Current `preferred_edition` excluded from linked editions section.
   - Section hidden completely when 0 distinct linked editions remain (default: 1 owned edition -> no section).
3. **Share UX Bug Fix & Payload Polish**:
   - `navigator.share()` user cancellation (`AbortError` / `NotAllowedError`) caught cleanly without opening fallback modal.
   - Compact masked link format in modal (`nu-digital-library.vercel.app/b/••••••••`) while copying complete URL to clipboard.
   - Structured text payload includes title, author, and owner attribution (`From <Display Name>'s Library`).
4. **Library Sorting Audit**:
   - `Recently Added`: `user_library_entries.added_at DESC`.
   - `Title A–Z`: `localeCompare('tr-TR', { sensitivity: 'base', numeric: true })` for deterministic Turkish title sorting.
5. **Private Library Informational Banner**:
   - Replaced red error styling with calm slate/amber informational treatment.
6. **Automated & Production Verification**:
   - Unit test suite: 60/60 passing tests across 5 test files (`tests/unit/book-detail-cleanup.test.ts`, `barcode-exact-isbn-restoration.test.ts`, `golden-path-single-book.test.ts`, `barcode-cover-revised-flow.test.ts`, `single-book-ingestion-remediation.test.ts`).
   - GitHub Actions CI run `31274661304`: Success.
   - Production deployment: Ready.
   - Health endpoint: `200 OK` (`status: healthy`, `database: connected`).

---

## Technical Debt & Feature History

- **Phase 4 — Scan, Identify and Automatically Add Books**: Optimized & Production Hardened.
  - **Single-Book Ingestion Remediation**:
    - **Real Server-Side Cover Image Analysis**: Implemented server-side vision model analysis (`analyzeSingleCoverPhotoAction`) passing raw cover image bytes directly to connected vision adapters without manufacturing synthetic ISBNs.
    - **Deterministically Reconciled Cover Evidence Hierarchy**: Enforced precedence hierarchy: `User Correction > High-Confidence Visual Analysis (>= 70%) > Tokens Shared by Visual & OCR > Cleaned OCR Alone`.
    - **Candidate ISBN Immutability**: Fixed `resolveBarcodeEditionContext` to preserve unmutated provider candidate ISBNs (`isbn13`), forwarding scanned physical edition ISBNs (`scannedIsbn13`) separately for persistence override.
    - **100% Generic Work Resolution & Ranking**: Removed all hardcoded title alias maps (`nineteen eighty-four => 1984`) and named author penalties (`robert icke`/`duncan macmillan`), establishing generic title normalization, author token matching, and generic derivative classification (penalizing stage plays, graphic novels, and study guides).
  - **Bookshelf Scan Multi-Book Ingestion**: Implemented Bookshelf Scan (`/library/add/bookshelf`) featuring photography guidance, client-side canvas preparation (max 1920px, EXIF orientation correction), vertical edge projection spine bounding box segmentation (5–20 regions), multi-orientation OCR (0°, 90° CW, 270° CW) for vertical book spines, candidate scoring engine (0–100) with severe author-conflict rejection penalties, compact review grid with inline metadata editing, duplicate detection against existing library entries and same-session spines, local storage session persistence/recovery (`nu_bookshelf_scan_session`), and batch insertion server action (`batchAddBookshelfBooksAction`) with status preservation (`read`, `reading`, `want_to_read`, `to_buy`) and internal catalogue learning.
  - **Provider Truthfulness & Integrity Corrections**: Updated `lookupBookByIsbn` to return `[]` (`unresolved_external`) when live providers contain no reliable record (e.g. `9786056492556`), forbidding synthetic/mock provider claims and preserving provider match metadata across all candidates.
  - **Remote Supabase `to_buy` Enum Migration Pushed**: Executed `npx supabase db push --linked` applying migration `20260727000002_add_to_buy_status.sql` onto remote Supabase PostgreSQL DB, resolving database enum rejection.
  - **Authoritative Single-Source Search Architecture**: Removed server-side `ilike` title filter in `getUserLibraryEntries`. The client receives the complete library dataset for the active status scope and performs diacritic-tolerant fuzzy search and "Did you mean?" suggestions over full author and title vocabulary.
  - **Mobile Safari & Installed PWA Manual Entry Reliability**: Added `<Suspense>` boundary around `AddBookForm` on `/library/add/manual`, configured `serverActions: { bodySizeLimit: '10mb' }` in `next.config.ts`, added client-side image preprocessing (downscaling iPhone camera photos to max 1200px JPEG <300KB, correcting EXIF orientation, releasing canvas object URLs, and rejecting raw HEIC inputs with safe localized messages), created `AppRouteError` boundary trapping unhandled RSC render errors, and added PWA stale-chunk auto-recovery.
  - **Adaptive Dual-Engine Barcode Scanner & Hardware Controls**: Integrated Web Native `BarcodeDetector` API fast-path running concurrently with `@zxing/browser` fallback, logging structured diagnostic timings (`cameraStartRequestedAt`, `videoMetadataReadyAt`, `firstDecodeAttemptAt`, `successfulDecodeAt`). Added hardware capability detection for Flash/Torch toggle and Zoom slider controls. Redesigned wide Reticle frame (90% viewport width, EAN landscape ratio) and added adaptive timed guidance toasts. Ignored 5-digit EAN-5 price supplements without stopping the scan loop.
  - **Provider Cascade & Preserved ISBN Learning**: Provider hierarchy checks Internal Catalogue -> Google Books -> Open Library -> ISBNdb -> OCR -> User Confirmation. Preserved scanned ISBNs across `Scan Cover` and `Add with this ISBN` flows so that newly added books persist `primary_isbn` to Supabase, enabling 100% fast local catalogue resolution on subsequent scans.
  - **Free-First & BYOP AI Provider Architecture**: Implemented a multi-provider capability layer allowing users to connect their own OpenAI, Gemini, Anthropic, or custom OpenAI-compatible API keys securely (`/profile/providers`). Enforced fail-closed AES-256-GCM encryption using dedicated `PROVIDER_ENCRYPTION_KEY` & `PROVIDER_ENCRYPTION_KEY_VERSION` secrets (no Supabase service-role fallback). Hardened SSRF guard with HTTPS default, private IP range blocking, loopback rejection, and DNS pre-resolution. Implemented staged Bookshelf Scan ("Quick Scan" 100% free baseline + "Enhanced Scan" connected AI for unresolved spines). Enforced strict edition safety (`connected_ai_suggestion` provenance label only) and non-sensitive operational usage audit logging.

---

## Next Steps
- Product Owner physical validation on deployed iPhone/PWA build.
- Phase 5 — AI Summaries, Categorization & Recommendations.
