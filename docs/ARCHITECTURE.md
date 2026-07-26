# Architecture Specification — NU Digital Library

## 1. High-Level Architecture Overview
NU Digital Library is architected as a modern, decoupled web application and Progressive Web App (PWA) leveraging Next.js (App Router) deployed on Vercel, with Supabase serving as the backend database, authentication provider, and object storage service.

```
┌──────────────────────────────────────────────────────────────────────────┐
│                             CLIENT (Browser / PWA)                        │
│   React / Next.js Client Components + Tailwind CSS + html5-qrcode / ZXing │
└────────────────────────────────────┬─────────────────────────────────────┘
                                     │ HTTPS / REST / Server Actions
┌────────────────────────────────────▼─────────────────────────────────────┐
│                    NEXT.JS SERVER / VERCEL EDGE & SERVERLESS              │
│   ┌─────────────────────────┐  ┌─────────────────┐  ┌──────────────────┐  │
│   │ Book Lookup Service     │  │ AI Service Layer│  │ Share Link Engine│  │
│   │ (Google Books / OpenLib)│  │ (Provider Agnostic)│  │ (Token Validator)│ │
│   └────────────┬────────────┘  └────────┬────────┘  └────────┬─────────┘  │
└────────────────┼────────────────────────┼────────────────────┼────────────┘
                 │                        │                    │
┌────────────────▼────────┐      ┌────────▼────────┐  ┌────────▼────────────┐
│ External Metadata APIs  │      │ AI Provider API │  │ Supabase PostgreSQL │
│ (Google Books / OpenLib)│      │ (Gemini / OpenAI)│ │ (Data, Auth, RLS)  │
└─────────────────────────┘      └─────────────────┘  └─────────────────────┘
```

---

## 2. Technology Stack Selection
- **Frontend Framework**: Next.js (App Router, React 19 / Server Components).
- **Language**: TypeScript (Strict Mode).
- **Styling**: Tailwind CSS with custom design tokens.
- **Component Layer**: Radix UI primitives / shadcn/ui.
- **Backend / Database**: Supabase PostgreSQL with Row Level Security (RLS).
- **Authentication**: Supabase Auth (Email/Password & OAuth).
- **Storage**: Supabase Storage (Book cover uploads & cached images).
- **Deployment Platform**: Vercel (`nu-digital-library.vercel.app`).
- **Metadata Sources**: Google Books API (Primary), Open Library API (Fallback).
- **Barcode Scanning**: `@zxing/library` or `html5-qrcode` (Client-side browser WASM/JS).
- **AI Service Layer**: Abstracted server-side adapter pattern (Google Gemini API / OpenAI API).
- **PWA Integration**: `next-pwa` or `@ducanh2912/next-pwa` (Service Worker, Web App Manifest).

---

## 3. Layout Hierarchy & Component Ownership
- **Root Layout (`src/app/layout.tsx`)**:
  - Provides root `<html>`, `<body>`, global CSS, and `{children}` wrapper.
  - Does NOT render application header or footer.
- **Authenticated Application Layout (`src/app/(app)/layout.tsx`)**:
  - Owned by `(app)` route group covering `/library` and `/profile`.
  - Renders exactly one `<Header data-testid="app-header">` at top.
  - Renders `<main className="flex-1">` in center.
  - Renders exactly one `<Footer data-testid="app-footer">` at bottom.
  - Individual pages (`LibraryPage`, `ProfilePage`) do not re-render headers or footers.
- **Public Authentication Layout (`src/app/(auth)/layout.tsx`)**:
  - Owned by `(auth)` route group covering `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`.
  - Provides clean standalone auth container.

---

## 4. Authentication Callback & Redirect Architecture
- **Endpoint**: `/auth/callback` (`src/app/auth/callback/route.ts`).
- **Supported Parameters**:
  - `code`: PKCE authorization code.
  - `token_hash` & `type`: OTP hash verification (`signup`, `email`, `recovery`, `invite`).
  - `next`: Target redirect destination.
- **Open Redirect Protection**:
  - `next` is strictly validated to ensure it is a relative path starting with `/` (and not protocol-relative `//evil.com` or absolute `https://...`). Invalid URLs default safely to `/library`.
- **Session & Verification Handling**:
  - If `token_hash` + `type` provided, invokes `supabase.auth.verifyOtp`.
  - If `code` provided, invokes `supabase.auth.exchangeCodeForSession`.
  - If verification succeeds and active session exists -> redirect to `/library` (or safe `next` path).
  - If verification succeeds but no active session exists -> redirect to `/sign-in?verified=true` displaying a clear, translated success message.
  - If link is invalid or expired -> redirect to `/sign-in?error=invalid_verification_link` displaying a clear, translated error message.

---

## 5. Reasons Sanity & Render Are NOT Required
- **Sanity CMS**: Not required because NU Digital Library is a user-generated personal catalog app, not an editorial publishing magazine or CMS-driven marketing site. Bibliographic data comes from APIs and user shelves are stored in PostgreSQL.
- **Render Worker**: Not required because all backend logic operates within Vercel Serverless / Edge Functions and Supabase.
