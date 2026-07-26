# Database Model & Schema Specification — NU Digital Library

## 1. Schema Overview & Principles
The database design follows strict 3NF normalisation for global bibliographic metadata while isolating user-specific shelf entries, statuses, and private notes.

- **Global Entities**: `books`, `authors`, `book_authors`, `categories`, `subcategories`, `tags`, `book_tags`, `ai_summaries`, `recommendations`.
- **User Entities**: `profiles`, `user_library_entries`, `user_notes`, `shared_links`.

---

## 2. Table Specifications

### 2.1 `profiles`
Stores user profile attributes linked to Supabase Auth.
- `id` (UUID, Primary Key, Foreign Key -> `auth.users.id` ON DELETE CASCADE)
- `username` (TEXT, Unique, Nullable)
- `full_name` (TEXT, Nullable)
- `avatar_url` (TEXT, Nullable)
- `is_public` (BOOLEAN, Default: `false`)
- `preferred_language` (VARCHAR(5), Default: `'en'`, Check: `preferred_language IN ('en', 'tr')`)
- `created_at` (TIMESTAMPTZ, Default: `NOW()`)
- `updated_at` (TIMESTAMPTZ, Default: `NOW()`)

### 2.2 `authors`
Global repository of book authors.
- `id` (UUID, Primary Key, Default: `gen_random_uuid()`)
- `name` (TEXT, NOT NULL)
- `normalized_name` (TEXT, NOT NULL, Index)
- `created_at` (TIMESTAMPTZ, Default: `NOW()`)

### 2.3 `categories` & `subcategories`
Hierarchical genre classification.
- **`categories`**:
  - `id` (UUID, Primary Key)
  - `name` (TEXT, Unique, NOT NULL) -- e.g. "Fiction", "Non-Fiction", "Science & Technology"
  - `created_at` (TIMESTAMPTZ, Default: `NOW()`)
- **`subcategories`**:
  - `id` (UUID, Primary Key)
  - `category_id` (UUID, Foreign Key -> `categories.id` ON DELETE CASCADE)
  - `name` (TEXT, NOT NULL) -- e.g. "Sci-Fi", "Biography", "Computer Science"
  - `created_at` (TIMESTAMPTZ, Default: `NOW()`)

### 2.4 `books`
Canonical catalog of physical/digital books.
- `id` (UUID, Primary Key, Default: `gen_random_uuid()`)
- `isbn_13` (VARCHAR(13), Unique, Nullable, Index)
- `isbn_10` (VARCHAR(10), Unique, Nullable)
- `title` (TEXT, NOT NULL, Index)
- `subtitle` (TEXT, Nullable)
- `description` (TEXT, Nullable)
- `cover_image_url` (TEXT, Nullable)
- `publication_year` (INTEGER, Nullable)
- `publisher` (TEXT, Nullable)
- `language` (VARCHAR(10), Default: `'en'`)
- `category_id` (UUID, Foreign Key -> `categories.id`, Nullable)
- `subcategory_id` (UUID, Foreign Key -> `subcategories.id`, Nullable)
- `source_provider` (VARCHAR(20), Default: `'google_books'`) -- `google_books` | `open_library` | `manual`
- `source_id` (TEXT, Nullable)
- `created_at` (TIMESTAMPTZ, Default: `NOW()`)
- `updated_at` (TIMESTAMPTZ, Default: `NOW()`)

### 2.5 `book_authors`
Junction table mapping books to authors.
- `book_id` (UUID, Foreign Key -> `books.id` ON DELETE CASCADE)
- `author_id` (UUID, Foreign Key -> `authors.id` ON DELETE CASCADE)
- `author_order` (INTEGER, Default: 1)
- Primary Key: `(book_id, author_id)`

### 2.6 `tags` & `book_tags`
AI-generated and system topic tags.
- **`tags`**:
  - `id` (UUID, Primary Key)
  - `name` (TEXT, Unique, NOT NULL) -- e.g. "cyberpunk", "stoicism", "ai-ethics"
- **`book_tags`**:
  - `book_id` (UUID, Foreign Key -> `books.id` ON DELETE CASCADE)
  - `tag_id` (UUID, Foreign Key -> `tags.id` ON DELETE CASCADE)
  - Primary Key: `(book_id, tag_id)`

### 2.7 `user_library_entries`
Maps a user to a book in their personal collection with status and historical read date.
- `id` (UUID, Primary Key, Default: `gen_random_uuid()`)
- `user_id` (UUID, Foreign Key -> `profiles.id` ON DELETE CASCADE, Index)
- `book_id` (UUID, Foreign Key -> `books.id` ON DELETE CASCADE, Index)
- `status` (VARCHAR(20), NOT NULL, Check: `status IN ('READ', 'READING', 'WANT_TO_READ')`)
- `read_at` (DATE, Nullable) -- Historical read date timestamp for 'READ' status
- `created_at` (TIMESTAMPTZ, Default: `NOW()`)
- `updated_at` (TIMESTAMPTZ, Default: `NOW()`)
- Uniqueness Constraint: `UNIQUE(user_id, book_id)` (Prevents duplicate book entries)

#### Read Date (`read_at`) Data Rules:
1. `read_at` stores a date-only value (no time component).
2. When a book is added directly with status `READ`, `read_at` automatically defaults to `CURRENT_DATE`.
3. If a non-read book (`READING` or `WANT_TO_READ`) changes to `READ`, if `read_at` IS NULL, it defaults to `CURRENT_DATE`.
4. If a book status changes away from `READ`, `read_at` is preserved (not deleted) to retain historical data.
5. If the book status later returns to `READ`, the existing `read_at` is reused unless manually updated by the user.

### 2.8 `user_notes`
Private notes attached to a user's library entry.
- `id` (UUID, Primary Key, Default: `gen_random_uuid()`)
- `library_entry_id` (UUID, Unique, Foreign Key -> `user_library_entries.id` ON DELETE CASCADE)
- `user_id` (UUID, Foreign Key -> `profiles.id` ON DELETE CASCADE)
- `content` (TEXT, NOT NULL)
- `created_at` (TIMESTAMPTZ, Default: `NOW()`)
- `updated_at` (TIMESTAMPTZ, Default: `NOW()`)

### 2.9 `ai_summaries`
Cached AI-generated book summaries.
- `id` (UUID, Primary Key)
- `book_id` (UUID, Unique, Foreign Key -> `books.id` ON DELETE CASCADE)
- `summary_text` (TEXT, NOT NULL)
- `is_spoiler_free` (BOOLEAN, Default: `true`)
- `is_fiction` (BOOLEAN, Default: `false`)
- `model_version` (VARCHAR(50), NOT NULL)
- `created_at` (TIMESTAMPTZ, Default: `NOW()`)

### 2.10 `recommendations`
Cached AI/tag recommendation pairings.
- `id` (UUID, Primary Key)
- `source_book_id` (UUID, Foreign Key -> `books.id` ON DELETE CASCADE, Index)
- `recommended_book_id` (UUID, Foreign Key -> `books.id` ON DELETE CASCADE)
- `rationale` (TEXT, NOT NULL) -- Concise explanation (e.g. "Shares themes of dystopia and AI governance")
- `score` (NUMERIC(3,2), Default: 0.90)
- `created_at` (TIMESTAMPTZ, Default: `NOW()`)
- Uniqueness Constraint: `UNIQUE(source_book_id, recommended_book_id)`

### 2.11 `shared_links`
Tokenized public sharing records.
- `id` (UUID, Primary Key, Default: `gen_random_uuid()`)
- `user_id` (UUID, Foreign Key -> `profiles.id` ON DELETE CASCADE)
- `token` (TEXT, Unique, NOT NULL, Index)
- `resource_type` (VARCHAR(20), NOT NULL) -- `BOOK` | `STATUS_LIST` | `LIBRARY`
- `resource_id` (UUID, Nullable) -- e.g. `book_id` or null for full library
- `status_filter` (VARCHAR(20), Nullable) -- e.g. `READING`
- `is_active` (BOOLEAN, Default: `true`)
- `created_at` (TIMESTAMPTZ, Default: `NOW()`)

---

## 3. Row Level Security (RLS) Policies

### `profiles`
- **SELECT**: Public read if `is_public = true` OR `auth.uid() = id`.
- **UPDATE**: `auth.uid() = id`.

### `user_library_entries`
- **ALL**: `auth.uid() = user_id`.
- **SELECT (Shared Access)**: Readable via validated active `shared_links` token or if user's profile is public.

### `user_notes`
- **ALL**: `auth.uid() = user_id`. Strictly NO public select policy under any circumstances.

### Global Metadata (`books`, `authors`, `categories`, `tags`, `ai_summaries`, `recommendations`)
- **SELECT**: `true` (Publicly readable by authenticated and anon users).
- **INSERT/UPDATE/DELETE**: Restricted to Service Role (API backend).
