# Screen Specifications — NU Digital Library

> **Historical / superseded specification.** This file records earlier screen concepts, including `/home`, `/book/[id]`, `/discover`, AI recommendations and habit-oriented surfaces. It is retained for provenance only and is not implementation guidance. The current route and product authorities are `docs/PRODUCT.md`, `docs/ROADMAP.md`, `docs/CURRENT_STATUS.md` and `docs/ARCHITECTURE.md`.

## Design Philosophy
Every screen in NU Digital Library is clean, spacious, visual-first, and book-cover centered.
**Anti-Pattern Warning**: Absolutely no dense administrative dashboards, no habit charts, no daily page count progress bars, and no clutter.

---

## 1. Authentication (`/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`)
- **Purpose**: Authenticate returning users or onboard new users securely.
- **Content Hierarchy**:
  1. Brand header: NU Digital Library (*by Nazov Ventures* attribution, subtle).
  2. Minimalist form (Email, Password, Sign In / Sign Up toggle).
  3. Form validation messages & inline status banners.
- **Primary Action**: "Sign In" / "Create Account".
- **Secondary Actions**: "Forgot Password?", "Toggle Sign Up / Sign In".
- **Desktop Layout**: Centered card floating over ambient dark background.
- **Mobile Layout**: Full-screen layout with top brand logo and bottom-anchored auth controls.
- **Loading State**: Form buttons show inline spinner; inputs disabled during auth check.
- **Empty State**: N/A.
- **Error State**: Inline red alert banner for invalid credentials or email collisions.
- **Accessibility**: Keyboard navigable form controls, explicit `aria-describedby` error messaging, high contrast labels.

---

## 2. Home Dashboard (`/home`)
- **Purpose**: Visual overview of what the user is currently reading, recently added items, and quick discovery highlights.
- **Content Hierarchy**:
  1. Header: Quick search input & "Add Book" CTA.
  2. **Currently Reading Section**: Prominent visual horizontal row of book covers currently being read.
  3. **Recently Added Section**: Grid/Carousel of latest library additions.
  4. **Want to Read Spotlight**: Quick row of queued books.
  5. **AI Discovery Spotlight**: 2-3 personalized recommended titles with quick add buttons.
- **Primary Action**: "Add a Book" (floating or header button).
- **Secondary Actions**: "View Full Shelf" for any status section.
- **Desktop Layout**: Top navbar, multi-row horizontal carousels with generous cover art aspect ratios.
- **Mobile Layout**: Vertical scroll stack with snap-scroll horizontal carousels for cover rows. Bottom navigation bar active.
- **Loading State**: Skeleton cover card place-holders with shimmering gradient.
- **Empty State**: Friendly invitation cards: *"No books currently reading. Find your next read!"* with an instant "Add Book" button.
- **Error State**: Network retry toast if library fetch fails.
- **Accessibility**: Heading structure (`h1` -> `h2`), touch targets >= 44px, screen-reader cover image alt tags.

---

## 3. My Library (`/library`)
- **Purpose**: Full searchable, filterable visual bookshelf.
- **Content Hierarchy**:
  1. Header Bar: Navigation links (`My Library`, `Profile`), Language Switcher (`EN`/`TR`), Sign Out action.
  2. Heading: *"My Library"* / *"Kütüphanem"*.
  3. Status Tabs: `All`, `Read`, `Reading`, `Want to Read`.
  4. Bookshelf Display (Grid of book covers with status badges).
- **Primary Action**: Tap book cover to open Book Details.
- **Secondary Actions**: Quick status change on cover hover/long-press.
- **Desktop Layout**: Filter bar sticky at top, 4 to 6 column cover grid with hover tilt effect.
- **Mobile Layout**: Filter bar with horizontal scroll pills; 2 to 3 column cover grid.
- **Loading State**: Grid of 12 skeleton card rectangles pulsing smoothly.
- **Empty State**: Warm polished empty state: *"Your digital library is empty. Scan or add your first book."*
- **Error State**: Full screen error alert with "Reload Library" CTA.
- **Accessibility**: ARIA tabs for status filters, grid keyboard navigation, filter live-regions.

---

## 4. Add Book Hub (`/add`)
- **Purpose**: Central hub presenting the 4 modes of adding a book without friction.
- **Content Hierarchy**:
  1. Page Header: *"Add a Book to Your Library"*.
  2. Ingestion Mode Cards:
     - 📷 **Barcode / ISBN Scan** (*Fastest for physical books*).
     - 🖼️ **Cover Scan** (*Snap a photo of the cover*).
     - 🔍 **Title / Author Search** (*Search online catalog*).
     - ✍️ **Manual Entry** (*Fallback for rare/custom books*).
- **Primary Action**: Select Ingestion Mode.
- **Secondary Actions**: "Cancel" / "Return to Library".
- **Desktop Layout**: 4 equal grid cards with modern icon and hover micro-animations.
- **Mobile Layout**: Vertical stacked cards with prominent tap targets.
- **Loading State**: Instant render (client route).
- **Empty State**: N/A.
- **Error State**: N/A.
- **Accessibility**: Full keyboard focus ring, aria labels for card buttons.

---

## 5. Barcode / ISBN Scanner (`/add/scan-barcode`)
- **Purpose**: Live camera barcode recognition for instantaneous ISBN lookup.
- **Content Hierarchy**:
  1. Live video viewfinder with overlay bounding target box.
  2. Instructions: *"Align the ISBN barcode inside the frame"*.
  3. Flashlight toggle & Camera flip button (mobile).
- **Primary Action**: Automatic detection upon barcode alignment.
- **Secondary Actions**: "Switch to Search", "Enter Manually".
- **Desktop Layout**: WebCam feed in centered viewport overlay.
- **Mobile Layout**: Fullscreen camera view with translucent control bar.
- **Loading State**: Scanning spinner indicator around target reticle.
- **Empty State**: N/A.
- **Error State**: Permission denied banner with button to request camera access or open Search fallback.
- **Accessibility**: Text fallback instructions, screen reader notification on detection.

---

## 6. Cover Scanner (`/add/scan-cover`)
- **Purpose**: Camera photo capture or file upload of book cover for AI visual recognition.
- **Content Hierarchy**:
  1. Capture / Upload viewport.
  2. **"Take Photo"** / **"Upload Cover Image"** buttons.
  3. Preview image with **"Analyze Cover"** CTA.
- **Primary Action**: "Capture Photo" / "Analyze Cover".
- **Secondary Actions**: "Retake", "Switch to Barcode".
- **Desktop Layout**: Drag & drop zone with file selector and live preview.
- **Mobile Layout**: Native camera trigger with preview sheet.
- **Loading State**: AI Scanning animation across image preview (*"Analyzing title and author..."*).
- **Empty State**: Upload prompt container.
- **Error State**: "Could not detect title from cover. Try search instead."
- **Accessibility**: File input accessible via keyboard, status announcement during OCR scan.

---

## 7. Search Results Screen (`/add/search`)
- **Purpose**: Search external book catalogs (Google Books & Open Library) in real-time.
- **Content Hierarchy**:
  1. Persistent search bar with live auto-complete.
  2. Search results list: Cover thumbnail, Title, Author(s), Year, Publisher, ISBN, "Already in Library" indicator.
- **Primary Action**: Select a book result card to choose status and add.
- **Secondary Actions**: "Can't find your book? Add it manually".
- **Desktop Layout**: Wide search bar, 2-column result list with cover previews.
- **Mobile Layout**: Single column list view with large touch targets.
- **Loading State**: Shimmering result row skeletons.
- **Empty State**: *"No books found matching '[query]'. Check spelling or enter manually."*
- **Error State**: API failure notice with "Retry" button.
- **Accessibility**: Live region announcing result count (`"Found 12 matching books"`).

---

## 8. Manual Book Entry Fallback (`/add/manual`)
- **Purpose**: Fallback form when no external metadata can be found.
- **Content Hierarchy**:
  1. Form header: *"Add Custom Book Details"*.
  2. Required inputs: Title, Primary Author.
  3. Optional inputs: ISBN, Publication Year, Language, Publisher, Cover Image Upload.
  4. Status selector (`Read`, `Reading`, `Want to Read`).
- **Primary Action**: "Save Book to Library".
- **Secondary Actions**: "Cancel".
- **Desktop Layout**: Clean single-column centered form card.
- **Mobile Layout**: Full-width scrollable form controls with bottom sticky action button.
- **Loading State**: Submit button spinner.
- **Empty State**: N/A.
- **Error State**: Inline validation highlights for missing Title or Author.
- **Accessibility**: Explicit field labels, `aria-required`, error text linkage.

---

## 9. Book Details Screen (`/book/[id]`)
- **Purpose**: Complete view of a book in user's library with metadata, AI summary, personal notes, read date, and recommendations.
- **Content Hierarchy**:
  1. Hero Header: Large crisp book cover, Title, Author(s), Status Pill selector (`Read` | `Reading` | `Want to Read`), Share button.
  2. Historical Read Date (`read_at`): Displayed only for books with status `Read` (locale-aware date format, with edit & save action).
  3. Metadata strip: Year, Publisher, Language, ISBN, Main Category, Subcategory, AI Topic Tags.
  4. **Concise AI Summary**: Spoiler-free badge, 2-3 paragraph summary.
  5. **Personal Notes Area**: Private Markdown/text area with auto-save.
  6. **AI Recommendations**: Related books carousel with rationale.
  7. **More by Author**: Author catalog row.
  8. Footer Actions: Remove from Library.
- **Primary Action**: Status dropdown selection, Read Date edit, & Personal Notes auto-save.
- **Secondary Actions**: Share Book, Delete Book.
- **Desktop Layout**: Two-column layout (Left: Sticky large cover art & status pill; Right: Metadata, AI summary, Notes, Recommendations).
- **Mobile Layout**: Single vertical scrolling page starting with cover hero header.
- **Loading State**: Skeleton cover block and content text line shimmers.
- **Empty State**: N/A.
- **Error State**: *"Book not found in your library."* with link back to `/library`.
- **Accessibility**: Readable heading hierarchy, clear private notes indicator for screen readers.

---

## 10. Discover & Recommendations (`/discover`)
- **Purpose**: Serendipitous discovery based on user's library collection and AI insights.
- **Content Hierarchy**:
  1. Header: *"Personalized Recommendations"*.
  2. Recommended Shelves:
     - *"Because you read [Book Title]"* row (Cover, Title, Rationale badge).
     - *"Top Picks in [Category]"* row.
     - *"Trending in your favourite topics"* row.
- **Primary Action**: Click recommended title to view detail / add to `Want to Read`.
- **Secondary Actions**: "Regenerate Recommendations" button.
- **Desktop Layout**: Multi-row cover carousels with hover preview popovers showing the recommendation rationale.
- **Mobile Layout**: Touch scrollable cover rows with rationale underneath.
- **Loading State**: Animated recommendation card skeletons.
- **Empty State**: *"Add at least 3 books to your library to unlock personalized AI recommendations!"*
- **Error State**: Fallback display of general popular category titles.
- **Accessibility**: Screen reader accessible recommendation reasons (`aria-label`).

---

## 11. Public / Shared Library (`/share/[token]`)
- **Purpose**: Read-only display of a user's shared book, status list, or public library profile.
- **Content Hierarchy**:
  1. Public Header: *"[User]'s Library on NU Digital Library"*.
  2. Status Filter Pills (if full library shared).
  3. Book Cover Grid (Metadata, AI summary, category tags).
  4. Privacy Notice: *"Personal notes are excluded from shared views."*
- **Primary Action**: "Explore NU Digital Library" (sign-up invitation CTA).
- **Secondary Actions**: Filter by status.
- **Desktop Layout**: Read-only bookshelf grid without editing tools or notes section.
- **Mobile Layout**: Mobile-optimized read-only cover grid.
- **Loading State**: Public grid loading skeleton.
- **Empty State**: *"This shared list is currently empty."*
- **Error State**: *"Share link expired or revoked by owner (404)."*
- **Accessibility**: Semantic HTML, meta tag OpenGraph tags for rich social previews.

---

## 12. Profile & Privacy Settings (`/profile`)
- **Purpose**: Manage account identity, app theme, privacy controls, and data exports.
- **Content Hierarchy**:
  1. Account Details: Display Name (`full_name`), Avatar upload/change/remove (`avatar_url`).
  2. App Preferences: Language (`English` / `Türkçe`).
  3. **Privacy Controls**: Library Visibility (`Private` / `Public`).
- **Primary Action**: Save Profile Changes.
- **Secondary Actions**: Avatar Upload, Avatar Remove.
- **Desktop Layout**: Single-column centered form cards with clear section headers.
- **Mobile Layout**: Vertical stacked settings cards.
- **Loading State**: Form save spinner.
- **Empty State**: N/A.
- **Error State**: Inline alert for setting save failures.
- **Accessibility**: Toggle controls with explicit `aria-checked` states.

---

## 13. Empty States Specification
- **Design Rule**: Every empty state must be warm, visual, and actionable.
- **Components**: Vector artwork / book illustration, friendly title, concise explanation, primary CTA button ("Add Book", "Clear Filters").

---

## 14. Loading States Specification
- **Design Rule**: Use content-shaped skeleton screens with subtle pulse animation matching exact book cover aspect ratios (`2:3`). Avoid intrusive full-screen blocking spinners.

---

## 15. Error & No-Result States Specification
- **Design Rule**: Clear, non-technical error messages accompanied by actionable recovery options (e.g. "Retry", "Enter Manually", "Return Home"). Never leave the user stuck on a blank screen.
