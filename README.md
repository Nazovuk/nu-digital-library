# NU Digital Library

Personal zero-entry digital bookshelf for tracking books you have read, are reading, or want to read (`by BizneScope / Nazov Ventures`).

![CI](https://github.com/Nazovuk/nu-digital-library/actions/workflows/ci.yml/badge.svg) ![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg) ![Live](https://img.shields.io/badge/Vercel-Live-brightgreen.svg)

## Overview

- Supports camera barcode scanning, cover scanning, and live title/author search for fast book entry.
- Uses a single-status model (`Read`, `Reading`, `Want to Read`) with optional `read_at` timestamps and no gamification.
- Enforces single-user privacy via Supabase Auth and Row Level Security (RLS), with optional tokenized link sharing.
- Bring your own keys (BYOK) for Supabase, Google Books API, and optional AI adapters.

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

## Quick Start

```bash
cp .env.example .env.local
npm install
npm run lint
npm run typecheck
npm run test
npm run build
```
