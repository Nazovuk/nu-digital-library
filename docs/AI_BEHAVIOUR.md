# AI Behaviour & Service Specification — NU Digital Library

> **Historical / superseded specification.** This file records pre-V1.3 AI-summary, recommendation and tagging concepts for provenance only. It is not an active product requirement. The current authorities are `docs/PRODUCT.md`, `docs/ROADMAP.md`, `docs/CURRENT_STATUS.md` and `docs/ARCHITECTURE.md`; do not implement AI summaries, AI recommendations or background AI workflows from this document.

## 1. Role of AI & Core Boundaries
In NU Digital Library, AI is employed strictly as an intelligent assistant for enrichment, classification, and discovery.

### Non-Negotiable Factuality Rule
- **AI MUST NOT fabricate bibliographic metadata** (e.g. ISBN, publication year, author names, or page counts).
- All factual bibliographic metadata must originate from recognized sources (Google Books API / Open Library API) or explicit user manual input.
- model-assisted content (summaries, topic tags, recommendations) must be clearly distinguished in the UI with an "AI" visual indicator badge.

---

## 2. AI Capabilities & Responsibilities

### 2.1 Categorization & Tagging
- **Inputs**: Book Title, Subtitle, Author, Publisher Description.
- **Outputs**:
  - `main_category`: Single broad category (e.g., "Fiction", "Philosophy", "Technology").
  - `subcategory`: Optional specific genre (e.g., "Science Fiction", "Stoicism", "Software Architecture").
  - `topic_tags`: 3 to 5 lowercase tags (e.g., `["cyberpunk", "artificial-intelligence", "dystopia"]`).
- **Prompt Guardrails**: Restrict output to valid JSON matching predefined schema.

### 2.2 Concise Book Summaries
- **Inputs**: Book Title, Author, Description, Category.
- **Outputs**: 2-paragraph concise summary (~150-200 words).
- **Spoiler Policy**:
  - For fictional books: **STRICTLY SPOILER-FREE BY DEFAULT**. Prompts explicitly command the AI to summarize setup, central premise, and themes without revealing climactic twists, endings, or character fates.
  - Non-fiction: Synthesize central thesis and key insights concisely.

### 2.3 Similar-Book Recommendations & Rationale
- **Inputs**: User's library context, target book title, author, category, topic tags.
- **Outputs**: List of 3-5 recommended books.
- **Recommendation Rationale**: Every recommendation must include a short 1-2 sentence explanation of *why* it was suggested (e.g., *"Recommended because it shares the same philosophical exploration of consciousness found in Neuromancer."*).

### 2.4 Cover Recognition Assistance
- **Inputs**: High-resolution image of a book cover.
- **Outputs**: Extracted OCR text (Title, Author candidate), detected visual ISBN if visible, confidence score.
- **Pipeline**: Extracted candidates are immediately used to query Google Books API for official metadata matching.

---

## 3. Prompt Engineering & Response Validation
All AI operations utilize JSON Schema enforcement (`response_mime_type: "application/json"`) to ensure strict structural compliance.

### Example Summary Prompt Template
```
You are an expert literary curator for NU Digital Library.
Generate a concise summary for the following book.

Title: {title}
Author: {author}
Description: {description}
Category: {category}

CRITICAL RULES:
1. If the book is Fiction, the summary MUST BE ENTIRELY SPOILER-FREE.
2. Keep the summary under 200 words across 2 structured paragraphs.
3. Return raw JSON matching: { "summary": string, "is_fiction": boolean, "is_spoiler_free": boolean }
```

---

## 4. Caching, Cost Control & Regeneration
- **Global Caching**: AI summaries and recommendations are stored in the database (`ai_summaries`, `recommendations`) keyed by `book_id`.
- **Cost Reduction**: Once generated for a book, the summary is reused globally across all users who add that same book.
- **Regeneration**: Users can request a single regeneration of recommendations via a rate-limited button (max 1 regen per minute per user).

---

## 5. Fallback & Failure Handling
- **API Failure / Timeout**: If the AI provider returns an error or times out (>5s), the UI gracefully displays the original catalog description from Google Books with a soft fallback badge.
- **Rate Limit Hit**: Requests are queued or returned with fallback metadata without blocking user library cataloging.
