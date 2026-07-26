# User Flows Specification — NU Digital Library

## 1. Flow Overview & Principles
User interaction in NU Digital Library is designed around minimal friction and maximum visual clarity. Users must never be blocked by mandatory forms or required habit inputs.

---

## 2. Comprehensive User Flows

### Flow 1: First-Time Registration & Email Verification
1. User lands on the root URL (`/`). If unauthenticated, server middleware redirects to `/sign-in`.
2. User chooses **Sign Up** (`/sign-up`) entering email, password, and password confirmation.
3. Upon registration, Supabase Auth creates the user and database trigger creates the `profiles` record.
4. If email confirmation is required, clear verification notice is displayed on sign-up page.
5. User clicks the verification link in their email (`/auth/callback?token_hash=...&type=signup&next=/library` or `?code=...`).
6. `/auth/callback` handles token exchange:
   - **If session established**: Redirects safely to `/library`.
   - **If verified without active session**: Redirects to `/sign-in?verified=true` displaying a clear, translated success message (*"Your email address has been verified successfully. Please sign in."*).
   - **If link expired or invalid**: Redirects to `/sign-in?error=invalid_verification_link` displaying a clear, translated error message (*"Verification link is invalid or has expired."*).
   - **Open redirect protection**: `next` parameter sanitized to ensure only relative internal paths (e.g., `/library`) are allowed.
7. User lands on `/library` featuring the single application header, single footer, and polished empty bookshelf state.

### Flow 2: Adding a Book by Barcode / ISBN Scan
1. User taps **"Add Book"** -> selects **"Scan Barcode"** on mobile/desktop camera view (`/add/scan-barcode`).
2. Browser requests camera permission.
3. User aligns ISBN barcode within the viewport target box.
4. Barcode scanner library (e.g. `@zxing/library` or `html5-qrcode`) detects ISBN string (EAN-13 / ISBN-13 or ISBN-10).
5. System triggers background API call `GET /api/books/lookup?isbn={isbn}`.
6. Haptic / visual feedback confirms detection.
7. System checks if book already exists in user's library:
   - **If duplicate**: Triggers Flow 6 (Duplicate-Book Handling).
   - **If new**: Navigates to confirmation drawer/modal with pre-fetched metadata (cover, title, author, year).
8. User selects status (`Read`, `Reading`, `Want to Read`) — defaults to `Want to Read`.
9. If status is `Read`, `read_at` automatically defaults to the addition date (no required date entry).
10. User clicks **"Add to My Library"**.
11. Background job triggers AI enrichment (category, tags, summary). User is returned to `/library` or `/book/[id]`.

### Flow 3: Adding a Book by Cover Scan
1. User taps **"Add Book"** -> selects **"Scan Cover"** (`/add/scan-cover`).
2. User snaps or uploads a photo of the book cover.
3. System sends image to server endpoint `POST /api/books/cover-recognize`.
4. AI service processes cover image (OCR title/author text + visual feature match).
5. Endpoint queries Google Books / Open Library with extracted title/author/ISBN candidate.
6. Returns top matching candidates ordered by confidence score.
7. User verifies and selects the correct book match.
8. User chooses status (`Read`, `Reading`, `Want to Read`) and clicks **"Save Book"**. If `Read`, `read_at` defaults to addition date.

### Flow 4: Adding a Book by Search (Title / Author)
1. User taps **"Add Book"** -> enters text in search input (`/add/search`).
2. System debounces input (300ms) and queries `GET /api/books/search?q={query}` (Google Books API with Open Library fallback).
3. Search result list renders visual cards showing book covers, titles, authors, and publication years.
4. User selects a book card.
5. System checks for duplicate in user library:
   - If present, show status banner ("Already in your library as [Reading]").
   - If absent, display status selector.
6. User confirms status -> Book is added to library with AI background processing.

### Flow 5: Manual Fallback Entry
1. User searches or scans, but no match is found (or user explicitly taps **"Enter Manually"**).
2. Clean, minimal form renders (`/add/manual`):
   - **Required fields**: Title, Primary Author.
   - **Optional fields**: ISBN, Publication Year, Language, Publisher, Cover Image Upload.
3. User fills minimum details and selects Status (`Read`, `Reading`, `Want to Read`).
4. User taps **"Save Manual Book"**.
5. Custom book record is created and assigned to user's library.

### Flow 6: Duplicate-Book Handling
1. During any add flow (barcode, cover, search, manual), system checks `user_library_entries` for `(user_id, book_id)`.
2. If match found:
   - System renders modal: **"This book is already on your bookshelf."**
   - Displays current assigned status (e.g., `Want to Read`).
   - Offers actions:
     - **"Change Status"** (e.g., switch from `Want to Read` to `Reading`).
     - **"View Book Details"**.
     - **"Cancel"**.
3. No duplicate database entry is created.

### Flow 7: Selecting & Changing Book Status and Historical Read Date (`read_at`)
1. From any book card, detail page, or add drawer, status buttons are available: `Read` | `Reading` | `Want to Read`.
2. Selecting a status performs an optimistic UI update and issues `PATCH /api/library/[id]/status`.
3. Read Date (`read_at`) rules:
   - If a book is assigned status `Read` for the first time, `read_at` defaults to `CURRENT_DATE`.
   - The user may later manually edit the `read_at` date from the book details screen (date-only, no time).
   - If a book changes status away from `Read` (e.g. to `Reading`), the existing `read_at` value is preserved.
   - If the book later returns to `Read`, the existing `read_at` date is reused.
4. Toast notification confirms update: *"Moved to 'Reading'"*.

### Flow 8: Writing Personal Notes
1. User opens Book Detail screen (`/book/[id]`).
2. Scrolls to **Personal Notes** section (collapsible or tabbed, clearly marked *Private*).
3. User types or edits Markdown / plain text in the notes editor.
4. Auto-saves on blur or 1000ms debounce (`PATCH /api/library/[id]/notes`).
5. Visual indicator confirms *"Notes saved (Private)"*.

### Flow 9: Viewing AI Recommendations & Author Works
1. User opens Book Detail screen (`/book/[id]`) or Discover tab (`/discover`).
2. System fetches AI recommendations cached for that book (`GET /api/books/[id]/recommendations`).
3. Card carousel displays 3-5 recommended titles with:
   - Cover art, Title, Author.
   - **Why Recommended**: Concise 1-2 sentence AI rationale (e.g., *"Explore this if you loved the narrative tone and philosophical themes of..."*).
4. **More by Author** section displays other fetched works by the same author.
5. User can click any recommended book to view its details or add it directly to `Want to Read`.

### Flow 10: Sharing a Single Book
1. User opens Book Detail screen (`/book/[id]`).
2. Taps **"Share Book"** button.
3. Share modal pops up with options:
   - **Generate Public Share Link** (toggles `is_public` flag / generates secure token).
   - Copy Link CTA button.
4. Preview clearly highlights: *"Cover, Title, Author, Category, AI Summary will be public. Your Personal Notes will remain strictly private."*

### Flow 11: Sharing a Library or Status List
1. User navigates to **Profile & Privacy Settings** (`/profile`).
2. User toggles **"Library Visibility"** to `Public` (or generates shelf share links).
3. System creates a unique slug or token URL (e.g. `nudigitallibrary.com/share/u/[username]` or `nudigitallibrary.com/share/list/[token]`).
4. User copies link to share publicly.
5. Anyone accessing the share link sees a clean, read-only bookshelf (Notes completely omitted).

### Flow 12: Making a Public Profile / Share Link Private Again
1. User goes to `/profile` or opens book share settings.
2. User clicks **"Revoke Link"** or toggles **"Library Visibility"** to `Private`.
3. System updates database flag `is_public = false` or invalidates share token.
4. Subsequent public visits return `404 Not Found` or `410 Gone`.

### Flow 13: Failure & No-Result Scenarios
- **Camera Access Denied**: System displays fallback message with CTA to switch to Title/Author search or manual entry.
- **Barcode Not Found in APIs**: System displays *"ISBN not found in catalog"* with CTA to try Cover Scan or Manual Entry.
- **Network Offline (PWA mode)**: Cached shell and local library data rendered; add operations queued locally or user informed of offline status.
- **AI Service Degradation**: Bibliographic metadata displays normally; AI summary/recommendations show fallback state *"AI summary generating..."* or retry button without breaking core library features.
