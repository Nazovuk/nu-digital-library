# Design System Specification — NU Digital Library

## 1. Brand Identity & Visual Philosophy
**NU Digital Library** is designed as a calm, editorial, cover-first digital sanctuary for books.
Supporting Attribution: *by Nazov Ventures* (rendered in small, subtle muted caption typography).

### Core Principles
- **Book Cover as Hero**: Visual hierarchy prioritizes high-resolution book cover artwork over dense data tables.
- **Editorial Restraint**: Generous whitespace, refined typography, and subtle micro-interactions replace busy dashboard widgets and aggressive color fills.
- **Fluid Light & Dark Harmony**: Seamless adaptation between light and dark modes without harsh contrast or muted illegibility.
- **Zero Clutter**: Avoid unnecessary metrics cards, chart widgets, or dense tabular administrative layouts.

---

## 2. Color System Principles
*(Exact hex values deferred to client-side implementation testing; semantic design tokens defined below)*.

- **Surface Tokens**:
  - `bg-background`: Deep obsidian/slate in dark mode; crisp warm off-white paper in light mode.
  - `bg-surface`: Subtle translucent glass/paper surface for elevated cards and modals.
  - `bg-surface-hover`: Micro-highlight on hover.
- **Text Tokens**:
  - `text-primary`: High contrast serif/sans for book titles and page headers.
  - `text-secondary`: Muted neutral for authors, publishers, and metadata labels.
  - `text-tertiary`: Soft caption text for subtle attributions.
- **Status Tokens (Subtle Pill Badges)**:
  - `status-read`: Soft sage green background token.
  - `status-reading`: Warm amber/terracotta background token.
  - `status-want`: Muted indigo/slate background token.

---

## 3. Typography Hierarchy
Typography uses a sophisticated pairing of a modern serif display font (for book titles and section headers) with a clean, highly legible sans-serif UI font (for controls, metadata, and body text).

- **Display H1**: `font-serif`, `text-3xl` (mobile) / `text-4xl` (desktop), `tracking-tight`.
- **Section H2**: `font-serif`, `text-xl` (mobile) / `text-2xl` (desktop), `font-medium`.
- **Card Title**: `font-sans`, `text-base`, `font-semibold`, `line-clamp-2`.
- **Author / Subhead**: `font-sans`, `text-sm`, `text-secondary`.
- **UI Label / Pill**: `font-sans`, `text-xs`, `font-medium`, `uppercase`, `tracking-wider`.
- **Body / Notes**: `font-sans`, `text-sm` / `text-base`, `leading-relaxed`.

---

## 4. Layout & Spacing Principles
- **Grid Layout**: Responsive CSS Grid utilizing container queries:
  - Mobile (<640px): 2 or 3 column cover grid (`gap-4`).
  - Tablet (640px - 1024px): 4 column cover grid (`gap-6`).
  - Desktop (>1024px): 5 or 6 column cover grid (`gap-8`).
- **Aspect Ratio**: All book cover containers strictly enforce standard 2:3 aspect ratio (`aspect-[2/3]`) with `object-cover` and rounded subtle corners (`rounded-lg`).
- **Elevation & Shadows**: Soft ambient shadow (`shadow-md` / `shadow-xl`) simulating physical book elevation on hover.

---

## 5. Navigation Behavior
- **Desktop**: Clean top navigation bar containing:
  - Left: Logo (*NU Digital Library*) + subtle attribution (*by Nazov Ventures*).
  - Center: Main links (`Home`, `My Library`, `Discover`).
  - Right: `Add Book` CTA button + Profile Avatar.
- **Mobile**: Bottom Navigation Bar (4 key destinations: `Home`, `Library`, `Add (+)`, `Discover`, `Profile`).

---

## 6. Component Principles

### 6.1 Book Cover Card
- Renders cover image with 2:3 aspect ratio.
- Status indicator: Floating discrete top-right pill or subtle bottom accent strip.
- Hover Effect: Subtle 3D scale-up transform (`scale-105`), subtle shadow elevation, and smooth 200ms transition.

### 6.2 Status Toggle Selector
- Segmented control / pill button group (`Read` | `Reading` | `Want to Read`).
- Instant visual feedback on switch with subtle spring animation.

### 6.3 Form Controls
- Clean, border-only inputs with smooth focus ring (`focus:ring-2 focus:ring-primary/20`).
- No heavy backgrounds or noisy borders.

### 6.4 AI Content Containers
- Highlighted with a subtle ambient gradient outline or discrete "AI Summary" / "AI Recommendation" badge to clearly distinguish generated insights from source bibliographic metadata.

---

## 7. Motion & Animation Constraints
- Micro-animations limited to 150ms - 250ms ease-out transitions.
- Reduced Motion: Respect `prefers-reduced-motion` media queries by disabling transforms and scale effects.
