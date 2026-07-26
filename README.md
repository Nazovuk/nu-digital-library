# NU Digital Library
*An AI-assisted personal digital library that records, organises, and helps users rediscover the books they have read, are reading, or want to read.*

*(Optional attribution: by Nazov Ventures)*

---

## Current Project Status
> [!NOTE]
> **Phase 0 — Product & Architecture Specification Complete**.
> No application code, dependencies, or cloud services have been initialized yet. Implementation commences in Phase 1.

---

## Overview & Core Principles
NU Digital Library is designed around minimal friction and maximum visual clarity. It eliminates manual cataloging effort through multi-modal acquisition (barcode camera scan, cover recognition, auto-suggest search) and automatic AI enrichment.

### Non-Negotiable Product Rules
- **No habit tracking** or reading speed metrics.
- **No page progress** bars or calendar reading logs.
- **No ratings** or public reviews.
- **No gamification**, streaks, or badges.
- **No social network** features or public feeds.
- **Private notes by default**, strictly excluded from shared links.
- **Single status assignment**: `Read`, `Reading`, or `Want to Read`.

---

## Documentation Map

All specifications are maintained in the [`docs/`](./docs) directory:

| Document | Purpose |
|---|---|
| [`docs/PRODUCT.md`](./docs/PRODUCT.md) | Vision, target users, MVP scope, non-goals, functional matrix |
| [`docs/USER_FLOWS.md`](./docs/USER_FLOWS.md) | Step-by-step user interaction flows & edge case handling |
| [`docs/SCREEN_SPECIFICATIONS.md`](./docs/SCREEN_SPECIFICATIONS.md) | Complete 15 screen designs, layouts, states, accessibility |
| [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) | Tech stack, server boundaries, AI layer, caching, Sanity/Render rationale |
| [`docs/DATABASE.md`](./docs/DATABASE.md) | Normalized database model, tables, keys, RLS security policies |
| [`docs/DESIGN_SYSTEM.md`](./docs/DESIGN_SYSTEM.md) | Visual principles, typography, grid layout, component rules, motion |
| [`docs/AI_BEHAVIOUR.md`](./docs/AI_BEHAVIOUR.md) | AI inputs, outputs, factuality rules, spoiler policy, cost control |
| [`docs/SECURITY.md`](./docs/SECURITY.md) | Authentication boundaries, RLS rules, secret handling, note shielding |
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | 8-phase execution roadmap with acceptance criteria |
| [`docs/DECISIONS.md`](./docs/DECISIONS.md) | Architecture Decision Records (ADRs) |
| [`docs/CURRENT_STATUS.md`](./docs/CURRENT_STATUS.md) | Real-time project status and risk tracker |
| [`docs/TESTING.md`](./docs/TESTING.md) | Testing strategy across unit, integration, E2E, scanner, and RLS |
| [`AGENTS.md`](./AGENTS.md) | Instructions and rules for AI pair programming sessions |

---

## Intended Technical Stack
- **Framework**: Next.js (App Router, React 19, TypeScript)
- **Styling**: Tailwind CSS & Radix UI / shadcn/ui
- **Backend & Database**: Supabase PostgreSQL with Row Level Security (RLS)
- **Auth & Storage**: Supabase Auth & Storage
- **Hosting**: Vercel
- **Metadata APIs**: Google Books API (Primary), Open Library API (Fallback)
- **AI Service**: Abstracted server-side adapter (Google Gemini API / OpenAI API)
