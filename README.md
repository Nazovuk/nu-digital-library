# NU Digital Library

**Personal zero-entry digital bookshelf with strict single-user privacy**

A Next.js 16 and Supabase digital library for recording, organising, and rediscovering books you have read, are reading, or want to read without gamification noise.

![CI](https://github.com/Nazovuk/nu-digital-library/actions/workflows/ci.yml/badge.svg)
![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Live](https://img.shields.io/badge/vercel-live-brightgreen.svg)

## Preview

![NU Digital Library preview](./docs/screenshots/preview.png)

## Features

- **Zero-Entry Acquisition** - Camera barcode scan, cover scan, and live title/author search
- **Single-Status Bookshelf** - Clean `Read`, `Reading`, and `Want to Read` model with no gamification
- **Historical Read Date** - Simple `read_at` timestamp for finished books without habit-tracking noise
- **Strict Privacy & RLS** - Single-user Supabase Auth with Row Level Security and optional tokenized sharing
- **BYOK Integrations** - Bring your own Supabase, Google Books API, and optional AI adapter credentials

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend / Server | Next.js 16, React 19, TypeScript, Tailwind CSS |
| Auth / Database | Supabase Auth, PostgreSQL (RLS), Storage |
| Scanning / OCR | `@zxing/browser`, `tesseract.js` |
| Testing | Vitest, Playwright |

## Project Structure

```text
nu-digital-library/
├── src/            # Next.js App Router pages, components, and libs
├── supabase/       # Migrations and security policies
├── tests/          # Unit, component, and E2E tests
├── scripts/        # Verification helpers
├── public/         # Static assets
└── docs/           # Architecture and product specifications
```

```mermaid
flowchart LR
  User["Browser / Camera Scan"] --> Next["Next.js 16 App Router"]
  Next --> Auth["Supabase Auth & RLS"]
  Next --> DB["Supabase PostgreSQL"]
  Next --> Storage["Supabase Storage"]
  Next --> Books["Book Metadata APIs (BYOK)"]
```

## Quick Start

```bash
cp .env.example .env.local
npm install
npm run lint
npm run typecheck
npm run test
npm run build
```

## License

MIT — see [LICENSE](./LICENSE).
