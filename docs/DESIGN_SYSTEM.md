# Design System Specification — NU Digital Library

## 1. Product Identity

NU Digital Library is a calm, cover-first personal library. The implemented UI is dark-only: deep slate surfaces, high-contrast neutral text and amber product actions. Book covers and titles remain the primary visual content; interface decoration stays restrained.

## 2. Semantic Tokens

Tokens live in `src/app/globals.css`. Components should use their semantic aliases instead of repeating raw palette values when a shared role exists.

| Role | Tailwind alias | CSS source |
| --- | --- | --- |
| App background | `bg-app` | `--ui-color-app` |
| Standard surface | `bg-surface` | `--ui-color-surface` |
| Raised surface | `bg-surface-elevated` | `--ui-color-surface-elevated` |
| Primary text | `text-content` | `--ui-color-text-primary` |
| Secondary text | `text-content-secondary` | `--ui-color-text-secondary` |
| Muted text | `text-content-muted` | `--ui-color-text-muted` |
| Border | `border-line` | `--ui-color-border` |
| Primary action | `bg-action` | `--ui-color-action` |
| Keyboard focus | `outline-focus` / global focus rule | `--ui-color-focus` |
| Destructive action | `bg-danger` | `--ui-color-danger` |

The action foreground is slate, not white, to retain contrast on amber. Destructive actions use rose and must not reuse the primary amber treatment.

## 3. Reading Status Palette

Status styling is defined once by `bookStatusToneClass` in `src/lib/ui/book-status.ts` and rendered by semantic classes from `globals.css`.

| Status | Tone | Class |
| --- | --- | --- |
| Read | Emerald | `status-tone-read` |
| Reading | Sky | `status-tone-reading` |
| Want to Read | Violet | `status-tone-want-to-read` |
| To Buy | Rose | `status-tone-to-buy` |

Every status control or badge retains its localized text. Color is supportive and never the only status signal.

## 4. Layout and Spacing

- Page content uses `app-page-container`, a maximum width of `80rem`, safe-area-aware gutters and responsive `1rem` / `1.5rem` / `2rem` inline spacing.
- Default page spacing is `1.5rem` on mobile and `2rem` from the small breakpoint.
- Shared radii are `rounded-control`, `rounded-card` and `rounded-panel`.
- Shared elevation is limited to `shadow-card` and `shadow-panel`.
- Existing cover grids retain their product-specific responsive columns and 2:3 cover ratio.

## 5. Shared Primitives

### Button

- Default: amber primary action.
- Secondary/outline/ghost: neutral navigation and supporting actions.
- Destructive: rose destructive action.
- Default and icon sizes are 44px high; large is 48px; intentional compact size is 36px.
- Disabled state is visually muted and non-interactive.

### Card and Badge

- Card uses the standard surface, border, radius, padding and restrained shadow tokens.
- Badge defaults to the amber product identity; neutral and success variants are explicit.
- Reading status badges use the status mapping, not the generic Badge variants.

### Dialog

The shared Dialog primitive provides `role="dialog"`, `aria-modal`, title/description linkage, initial focus, Tab containment, Escape and intentional overlay dismissal, background scroll lock and focus restoration. Specialized workflow modals migrate only with equivalent behavior tests.

## 6. Application Shell

- Header owns brand, authenticated Library/Profile navigation, locale and sign-out controls.
- Active navigation uses `aria-current="page"` for both exact and nested routes.
- Compact/icon controls always expose localized accessible names.
- At 320px the brand wordmark and navigation labels may collapse while destinations retain icons, names and 44px targets.
- Footer attribution remains quiet and outside the primary navigation hierarchy.

## 7. Focus, Motion and Accessibility

- All native links, controls and positive-tab-index elements receive a visible amber focus outline.
- `prefers-reduced-motion: reduce` minimizes animation and transition durations.
- Icons that duplicate visible text are hidden from accessibility APIs; icon-only controls require an accessible name.
- Text and layout must remain usable at 320, 375, 768, 1024 and 1440 CSS pixels without depending on clipped content to conceal overflow.

## 8. Scope Boundary

This foundation changes presentation and interaction semantics only. It does not alter routing, authentication, database/query behavior, Supabase policies, ingestion, book lifecycle, sharing permissions or product workflows.
