# NU Digital Library

> **Your personal zero-entry digital bookshelf.**  
> *by Nazov Ventures*

[![Build & Verification CI](https://github.com/Nazovuk/nu-digital-library/actions/workflows/ci.yml/badge.svg)](https://github.com/Nazovuk/nu-digital-library/actions/workflows/ci.yml)
[![Vercel Deployment](https://img.shields.io/badge/Vercel-Live-success)](https://nu-digital-library.vercel.app)

NU Digital Library is an AI-assisted personal digital library designed to record, organise, and help users rediscover the books they have read, are reading, or want to read.

## Architecture

```mermaid
flowchart LR
  User["Browser / Camera Scan"] --> Next["Next.js 16 App Router"]
  Next --> Auth["Supabase Auth & RLS"]
  Next --> DB["Supabase PostgreSQL"]
  Next --> Storage["Supabase Storage (avatars)"]
  Next --> Books["Book Metadata APIs (BYOK)"]
  Next --> AI["Optional AI Adapters (BYOK)"]
```

---

## 🚀 Architectural Principles & Zero-Entry Philosophy

- **Near-Zero Manual Entry**: Multi-modal acquisition via camera barcode scan, cover camera scan, or live title/author search.
- **Visual-First Bookshelf**: Clean, uncluttered layout centered around book cover art.
- **Single-Status Workflow**: Every book belongs to exactly one status: `Read`, `Reading`, or `Want to Read`.
- **Historical Read Date (`read_at`)**: Simple historical date timestamp for `Read` books. Defaults automatically to addition date; editable by the user. No habit tracking, calendars, or page progress counters.
- **Strict Privacy**: Single-user personal library model with optional tokenized link sharing. Personal notes are strictly private.
- **No Gamification**: Explicitly excludes page progress bars, streaks, daily goals, ratings, or social noise.

---

## 🛠️ Technology Stack

- **Framework**: [Next.js 16 (App Router)](https://nextjs.org/) with React 19 & TypeScript Strict Mode.
- **Styling**: Tailwind CSS & Lucide Icons.
- **Backend & Database**: [Supabase](https://supabase.com/) PostgreSQL with Row Level Security (RLS).
- **Authentication**: Supabase Auth with server-side cookie middleware.
- **Storage**: Supabase Storage (`avatars` bucket).
- **Hosting & CI**: [Vercel](https://vercel.com/) Continuous Deployment & GitHub Actions.

---

## 📊 Current Implementation Status

- **Phase 0 (Documentation & Specifications)**: Completed.
- **Phase 1 (Foundation & Cloud Integrations)**: Completed & Verified.
- **Phase 1 Security Remediation**: Completed & Verified.
- **Phase 2 (Authentication & Minimal Profile)**: Completed & Verified.
  - Auth routes (`/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`, `/auth/callback`).
  - Session management & server-side route protection.
  - Minimal profile (`/profile` with display name, avatar storage, language `EN`/`TR`, visibility `Private`/`Public`).
  - Protected empty library shell (`/library`).
  - Read date (`read_at`) specifications integrated across all project documentation.

---

## 🧪 Testing & Verification

Run local test suites:

```bash
# Unit & Component Tests
npm run test

# Linting Check
npm run lint

# TypeScript Compilation Check
npm run build

# End-to-End Playwright Tests
npx playwright test
```

---

## Self-Hosting / Bring Your Own Keys

This repository contains no hosted backend or shared credentials. To run your own instance, create your own Supabase project, copy `.env.example` to `.env.local`, and supply your own `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_BOOKS_API_KEY`, `PROVIDER_ENCRYPTION_KEY`, and any optional AI provider keys. Set `PROD_READONLY_URL` if running read-only Playwright checks against your own deployment.

---

## 📜 License

MIT — see [LICENSE](./LICENSE).
