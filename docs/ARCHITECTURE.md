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
- **Deployment Platform**: Vercel.
- **Metadata Sources**: Google Books API (Primary), Open Library API (Fallback).
- **Barcode Scanning**: `@zxing/library` or `html5-qrcode` (Client-side browser WASM/JS).
- **AI Service Layer**: Abstracted server-side adapter pattern (Google Gemini API / OpenAI API).
- **PWA Integration**: `next-pwa` or `@ducanh2912/next-pwa` (Service Worker, Web App Manifest).

---

## 3. Frontend & Server Boundaries
- **Server Components (RSC)**: Used by default for page rendering, initial library grid fetching, SEO metadata generation, and share link rendering.
- **Client Components (`'use client'`)**: Isolated to interactive UI elements:
  - Barcode camera viewport and frame processing.
  - Cover image upload / capture modal.
  - Live search debounced input.
  - Status toggle buttons with optimistic updates.
  - Markdown personal notes editor.
- **Server Actions & API Routes**:
  - `/api/books/lookup`: Server-side proxy querying Google Books / Open Library to avoid leaking API keys and enforce server-side caching.
  - `/api/books/cover-recognize`: Handles image upload, passes buffer to AI provider for OCR/vision analysis.
  - `/api/ai/enrich`: Generates category, subcategory, tags, and summary asynchronously.
  - `/api/ai/recommendations`: Computes or retrieves cached vector/tag-based book recommendations.

---

## 4. Book Metadata Provider Strategy
1. **Primary Provider**: **Google Books API** (`https://www.googleapis.com/books/v1/volumes?q=isbn:{isbn}`).
   - Fast, comprehensive metadata and high-resolution cover links.
2. **Fallback Provider**: **Open Library API** (`https://openlibrary.org/api/books?bibkeys=ISBN:{isbn}&format=json&jscmd=data`).
   - Invoked automatically when Google Books returns 0 results or encounters rate limits.
3. **Manual Fallback**: If both external APIs fail to resolve metadata, user is directed to the Manual Entry form (`/add/manual`).

---

## 5. AI Provider Abstraction Layer
The AI service is wrapped behind a strict interface interface: `IAIService`.

```typescript
export interface IAIService {
  analyzeCover(imageBuffer: Buffer): Promise<CoverRecognitionResult>;
  enrichBookMetadata(input: BookEnrichmentInput): Promise<BookEnrichmentOutput>;
  generateSummary(input: SummaryInput): Promise<BookSummaryOutput>;
  generateRecommendations(input: RecommendationInput): Promise<RecommendationOutput>;
}
```

- **Implementation**: `GeminiAIService` or `OpenAIAIService` implements `IAIService`.
- **Key Isolation**: AI API keys (`GEMINI_API_KEY` or `OPENAI_API_KEY`) reside exclusively in server-side environment variables and are never sent to client bundles.

---

## 6. Caching Strategy
- **Bibliographic Metadata**: Cached in Supabase `books` table globally. Once an ISBN / volume is retrieved, subsequent users adding the same book draw directly from `books` table without calling Google Books API again.
- **AI Summaries & Tags**: Cached in `ai_summaries` and `book_tags` tables per `book_id`.
- **HTTP / CDN Caching**: Next.js `fetch` caching (`revalidate: 86400`) applied to external Google Books API responses.
- **Client Library State**: React Query / SWR or Server Component revalidation (`revalidatePath('/library')`) for snappy status updates.

---

## 7. Image Handling
- External book cover URLs (e.g. from Google Books) are proxy-cached or stored directly in Supabase Storage (`covers` bucket) to eliminate mixed-content issues, broken image links, or third-party hotlinking restrictions.
- Next.js `<Image>` component configured with strict `remotePatterns` for optimized WebP delivery and responsive sizing.

---

## 8. PWA Approach
- **Manifest**: Web App Manifest (`manifest.json`) supporting `standalone` mode, primary branding icons (`192x192`, `512x512`), and splash screen.
- **Service Worker**: Caches app shell, static assets, and core UI icons for offline availability.
- **Offline Strategy**: Read-only access to locally cached library data when network connection is absent.

---

## 9. Reasons Sanity & Render Are NOT Required
- **Sanity CMS**: Not required because NU Digital Library is a user-generated personal catalog app, not an editorial publishing magazine or CMS-driven marketing site. Bibliographic data comes from APIs and user shelves are stored in PostgreSQL.
- **Render Worker**: Not required because all backend logic (lookup, AI requests, database operations, RLS checks) operates within Vercel Serverless / Edge Functions and Supabase. No persistent background daemon processes or separate microservice containers exist in MVP.

---

## 10. Internationalization (i18n) Planning
- Architectural preparation for multi-language support:
  - Routing structure prepared for locale prefixes (e.g., `/[locale]/library`) or cookie-based locale detection.
  - Translation key mappings for English (`en`) and Turkish (`tr`).
  - AI prompt templates structured to support output localized to the user's preferred language setting.

---

## 11. Architectural Areas Requiring Later Validation
1. **Camera Barcode Detection Precision**: Performance of `@zxing/library` across low-end mobile devices and varied lighting conditions.
2. **Google Books Rate Limits**: Daily quota monitoring under high traffic; verifying fallback trigger to Open Library.
3. **AI Vision Accuracy on Covers**: Evaluating OCR accuracy for stylized fonts on fantasy/literary book covers.
