# Testing Strategy Specification — NU Digital Library

## 1. Testing Philosophy & Quality Gate
NU Digital Library requires empirical runtime verification before any phase or feature is marked complete. Automated tests prevent regression across multi-modal ingestion, AI enrichment, privacy security, authentication, and responsive UI components.

---

## 2. Test Layer Pyramid

```
┌─────────────────────────────────────────────────────────┐
│              End-to-End Tests (Playwright)               │  <- User flows, auth, route protection, PWA
├─────────────────────────────────────────────────────────┤
│            Component & Accessibility Tests              │  <- Vitest / React Testing Library, axe-core
├─────────────────────────────────────────────────────────┤
│         Integration Tests (API & RLS Policies)          │  <- Database RLS, Metadata Lookups, Auth Callback
├─────────────────────────────────────────────────────────┤
│                  Unit Tests (Vitest)                    │  <- Utilities, Parsers, Formatters, Schema Validations
└─────────────────────────────────────────────────────────┘
```

---

## 3. Specific Test Specifications

### 3.1 Unit Testing (`Vitest`)
- **Focus**: Pure utility functions, Zod schema validation, metadata parsing, and authentication form validations.
- **Coverage Targets**:
  - ISBN-10 / ISBN-13 normalization and checksum calculation.
  - Search query debouncing logic.
  - Environment variable validation (`src/lib/validation/env.ts`).
  - Auth form validation logic (`tests/unit/auth.test.tsx`).
  - Profile settings and locale switching (`tests/unit/profile.test.tsx`).

### 3.2 Component & Accessibility Testing (`React Testing Library`)
- **Focus**: Isolated component rendering, design system pill state switching, dialog accessibility.
- **Key Test Cases**:
  - Header branding, navigation links, locale toggle, and sign out button rendering.
  - Status Toggle Pill selector state switching (`Read`, `Reading`, `Want to Read`).
  - Accessibility audit for form controls, explicit label linkages, and focus styling.

### 3.3 Integration & Security RLS Testing (`Supabase Local CLI`)
- **Focus**: Verify database Row Level Security policies and server API routes.
- **Critical Security Assertions**:
  - `profiles` RLS: Verified owner update policies and public read policies.
  - `avatars` Storage RLS: Owner bucket upload, update, select, and delete policies verified.
  - `library_notes` / `library_quotes` RLS: User A cannot read or mutate User B's annotations; cross-owner entry insertion is rejected.
  - Rating constraints/ownership: only `NULL` or 1–5 is accepted and other users cannot update the value.
  - Public Share Token RLS: sanitized share functions load approved book fields but **never** return rating, annotations, or annotation identifiers.

### 3.4 End-to-End Testing (`Playwright`)
- **Focus**: Critical user flows across mobile and desktop viewports (`375x667`, `1280x800`).
- **Key E2E Test Flows**:
  1. Unauthenticated route protection: Accessing `/library` or `/profile` redirects to `/sign-in`.
  2. Sign In page render and interactive user input validation.
  3. Sign Up page render with password confirmation.
  4. Forgot password email reset form workflow.

### 3.5 Deployment & Continuous Integration (`GitHub Actions` & `Vercel`)
- **Focus**: Automated post-deployment and commit checks.
- **Verifications**:
  - Health check endpoint `/api/health` returns `200 OK` (`database: connected`).
  - Production build checks (`npm run build`) complete cleanly with 0 TypeScript/ESLint warnings.
  - Vitest test suite (`npm run test`) runs and passes 100%.
