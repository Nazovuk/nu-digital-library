# Testing Strategy Specification — NU Digital Library

## 1. Testing Philosophy & Quality Gate
NU Digital Library requires empirical runtime verification before any phase or feature is marked complete. Automated tests prevent regression across multi-modal ingestion, AI enrichment, privacy security, and responsive UI components.

---

## 2. Test Layer Pyramid

```
┌─────────────────────────────────────────────────────────┐
│              End-to-End Tests (Playwright)               │  <- User flows, sharing, PWA
├─────────────────────────────────────────────────────────┤
│            Component & Accessibility Tests              │  <- Vitest / React Testing Library, axe-core
├─────────────────────────────────────────────────────────┤
│         Integration Tests (API & RLS Policies)          │  <- Database RLS, Metadata Lookups, AI Adapter
├─────────────────────────────────────────────────────────┤
│                  Unit Tests (Vitest)                    │  <- Utilities, Parsers, Formatters, Schema Validations
└─────────────────────────────────────────────────────────┘
```

---

## 3. Specific Test Specifications

### 3.1 Unit Testing (`Vitest`)
- **Focus**: Pure utility functions, Zod schema validation, metadata parsing, and AI prompt formatting.
- **Coverage Targets**:
  - ISBN-10 / ISBN-13 normalization and checksum calculation.
  - Search query debouncing logic.
  - Zod validation for API payloads.
  - Language code parsing (`en`, `tr`).

### 3.2 Component & Accessibility Testing (`React Testing Library` + `axe-core`)
- **Focus**: Isolated component rendering, design system pill state switching, dialog accessibility.
- **Key Test Cases**:
  - Book Cover Card aspect ratio rendering and hover interaction.
  - Status Toggle Pill selector state switching (`Read`, `Reading`, `Want to Read`).
  - Accessibility audit (`axe-core` clean scan) for form controls, dialog focus traps, ARIA labels.

### 3.3 Integration & Security RLS Testing (`Supabase Local CLI`)
- **Focus**: Verify database Row Level Security policies and server API routes.
- **Critical Security Assertions**:
  - `user_notes` RLS: Verify user A cannot query user B's notes under any conditions.
  - Public Share Token RLS: Verify share tokens load book catalog items but **never** return content from `user_notes`.
  - Duplicate Prevention: Verify attempting to insert duplicate `(user_id, book_id)` throws unique constraint error.

### 3.4 Camera Scanner Testing
- **Focus**: Mock camera stream triggers and barcode decoding pipeline.
- **Test Scenarios**:
  - Valid ISBN barcode input resolves book metadata from mock API.
  - Invalid barcode displays user-friendly error message with CTA to switch to Search mode.
  - Camera permission denial triggers fallback UI banner gracefully.

### 3.5 End-to-End Testing (`Playwright`)
- **Focus**: Critical user flows across mobile and desktop viewports (`375x667`, `1280x800`).
- **Key E2E Test Flows**:
  1. User authentication -> Add book via search -> Select status -> View on shelf.
  2. Edit private personal notes -> Verify auto-save -> Verify notes missing from shared public link.
  3. Change status from `Want to Read` to `Reading` -> Confirm optimistic shelf UI update.

### 3.6 Deployment Smoke Testing
- **Focus**: Automated post-deployment checks on Vercel preview/production URLs.
- **Verifications**:
  - `/` landing page loads within < 1.5s (LCP).
  - Health check endpoint `/api/health` returns `200 OK`.
  - Web App Manifest `manifest.json` serves valid JSON with valid icons.
