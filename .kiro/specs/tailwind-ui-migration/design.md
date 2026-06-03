# Design Document

## Overview

This design describes the migration of the frontend application from unstyled BEM-class markup to a fully styled UI using Tailwind CSS v4. The approach uses the official `@tailwindcss/vite` plugin for zero-config integration with the existing Vite 6 build pipeline — no PostCSS configuration files required.

Tailwind CSS v4 eliminates the need for `tailwind.config.js` and `postcss.config.js` files. Configuration is done entirely in CSS using `@theme` directives. The Vite plugin handles content detection automatically by scanning imported files from the module graph, and dark mode defaults to the `prefers-color-scheme` media query (matching Requirement 12).

### Key Design Decisions

1. **Tailwind v4 Vite plugin over PostCSS approach**: Tailwind v4's dedicated Vite plugin (`@tailwindcss/vite`) provides better HMR performance and simpler setup compared to the PostCSS plugin path. Since the project already uses Vite 6, this is the natural integration point.

2. **CSS-first configuration**: Tailwind v4 moves configuration into CSS with `@theme` blocks, eliminating JavaScript config files. Theme customizations (if needed) live in the CSS entry point.

3. **No component extraction**: All styling uses utility classes directly in JSX. No `@apply` abstractions or component CSS files — keeping the approach simple and grep-friendly.

4. **Conditional classes via template literals**: Conditional styling (active states, error states, disabled states) uses ternary expressions within template literals, replacing BEM modifier class logic.

5. **Dark mode via OS preference (media strategy)**: Tailwind v4 defaults to `prefers-color-scheme` for `dark:` variants — no configuration needed. This satisfies Requirement 12 without additional setup.

## Architecture

```mermaid
graph TD
    subgraph "Build Pipeline"
        A[vite.config.ts] -->|registers plugin| B["@tailwindcss/vite"]
        B -->|scans module graph| C[".tsx / .ts files"]
        B -->|processes| D[src/index.css]
        D -->|@import tailwindcss| E[Generated CSS bundle]
    end

    subgraph "Runtime"
        F[main.tsx] -->|imports| D
        F --> G[App.tsx]
        G --> H[LoginPage]
        G --> I[RegisterPage]
        G --> J[ChatPage]
        J --> K[RoomList]
        J --> L[MessageList]
        J --> M[SubscriptionErrorBanner]
    end

    subgraph "Styling Layers"
        E --> N[Preflight reset]
        E --> O[Utility classes]
        E --> P["dark: variants"]
        E --> Q["Responsive md: variants"]
    end
```

### File Changes Summary

| File | Action | Purpose |
|------|--------|---------|
| `frontend/package.json` | Add deps | `tailwindcss`, `@tailwindcss/vite` |
| `frontend/vite.config.ts` | Modify | Register `@tailwindcss/vite` plugin |
| `frontend/src/index.css` | Create | CSS entry point with `@import "tailwindcss"` |
| `frontend/src/main.tsx` | Modify | Import `./index.css` as first import |
| `frontend/src/pages/LoginPage.tsx` | Modify | Replace BEM with Tailwind utilities |
| `frontend/src/pages/RegisterPage.tsx` | Modify | Replace BEM with Tailwind utilities |
| `frontend/src/pages/ChatPage.tsx` | Modify | Replace BEM with Tailwind utilities |
| `frontend/src/components/RoomList.tsx` | Modify | Replace BEM with Tailwind utilities |
| `frontend/src/components/MessageList.tsx` | Modify | Replace BEM with Tailwind utilities |
| `frontend/src/components/SubscriptionErrorBanner.tsx` | Modify | Replace BEM with Tailwind utilities |

### Dependency Versions

| Package | Version | Purpose |
|---------|---------|---------|
| `tailwindcss` | `4.1.8` | Core framework (latest stable v4) |
| `@tailwindcss/vite` | `4.1.8` | Vite plugin for Tailwind v4 |

> Note: Pinned to exact versions per workspace policy. Both packages share the same version number as they are released together from the Tailwind monorepo.

## Components and Interfaces

### Build Configuration

#### `vite.config.ts`

```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
})
```

#### `src/index.css`

```css
@import "tailwindcss";
```

Tailwind v4 uses a single `@import "tailwindcss"` directive that includes base (Preflight), components, and utilities layers. No separate `@tailwind base/components/utilities` directives needed.

#### `main.tsx` (modification)

```typescript
import './index.css'; // Must be first import
// ... rest of existing imports
```

### Component Styling Patterns

#### LoginPage / RegisterPage (Auth Card Pattern)

Both pages share identical card layout styling:

```
Container: min-h-screen, flex items-center justify-center, px-4 md:px-8
            dark:bg-gray-900 bg-gray-50

Card:      w-full max-w-[480px] p-6 md:p-8 rounded-lg shadow-md border
           border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800

Title:     text-2xl font-bold text-gray-900 dark:text-gray-100 mb-6

Label:     block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1

Input:     w-full px-3 py-2 border border-gray-300 dark:border-gray-600
           rounded-md bg-white dark:bg-gray-700 text-gray-900
           dark:text-gray-100 focus:outline-none focus:ring-2
           focus:ring-blue-500 dark:focus:ring-blue-400

Field gap: space-y-4 on the form

Button:    w-full py-2 px-4 bg-blue-600 hover:bg-blue-700
           dark:bg-blue-500 dark:hover:bg-blue-600 text-white
           font-medium rounded-md focus:outline-none focus:ring-2
           focus:ring-blue-500 focus:ring-offset-2
           disabled:opacity-50 disabled:cursor-not-allowed

Error:     text-red-600 dark:text-red-400 text-sm mt-2
```

#### ChatPage (Two-Column Layout)

```
Wrapper:   flex flex-col h-screen bg-white dark:bg-gray-900

Layout:    flex flex-col md:flex-row flex-1 overflow-hidden

Sidebar:   w-full md:w-64 border-b md:border-b-0 md:border-r
           border-gray-200 dark:border-gray-700 flex flex-col
           bg-gray-50 dark:bg-gray-800

Main:      flex-1 flex flex-col overflow-hidden

Header:    p-4 border-b border-gray-200 dark:border-gray-700

Room name: text-lg font-semibold text-gray-900 dark:text-gray-100

Room desc: text-sm text-gray-500 dark:text-gray-400

Placeholder: flex-1 flex items-center justify-center
             text-gray-400 dark:text-gray-500
```

#### RoomList

```
Nav:          flex flex-col flex-1 overflow-hidden

Items (ul):   flex-1 overflow-y-auto

Button:       w-full text-left px-3 py-2 rounded-md
              hover:bg-gray-200 dark:hover:bg-gray-700
              focus:outline-none focus:ring-2 focus:ring-blue-500
              min-h-[44px]

Active btn:   bg-blue-100 dark:bg-blue-900 text-blue-900
              dark:text-blue-100 hover:bg-blue-100
              dark:hover:bg-blue-900

Room name:    block font-medium text-gray-900 dark:text-gray-100

Description:  block text-xs text-gray-500 dark:text-gray-400

Loading:      text-sm text-gray-400 dark:text-gray-500 text-center p-4

Error:        text-sm text-red-600 dark:text-red-400 p-4
```

#### MessageList

```
Container:    flex-1 overflow-y-auto p-4

Message item: mb-2

Sender:       font-semibold text-gray-900 dark:text-gray-100 mr-2

Text:         text-gray-800 dark:text-gray-200

Time:         text-xs text-gray-400 dark:text-gray-500 ml-2

Loading:      flex-1 flex items-center justify-center
              text-gray-400 dark:text-gray-500

Empty:        flex-1 flex items-center justify-center
              text-gray-400 dark:text-gray-500

Error:        text-red-600 dark:text-red-400 p-4
```

#### SubscriptionErrorBanner

```
Banner:   w-full px-4 py-3 bg-amber-100 dark:bg-amber-900
          flex items-center gap-2

Icon:     (unchanged, aria-hidden="true")

Text:     text-amber-900 dark:text-amber-100 text-sm font-medium
```

### Responsive Behavior

| Breakpoint | Sidebar | Main Area | Auth Cards |
|-----------|---------|-----------|------------|
| < 768px (below `md`) | Full-width, stacked above main | Full-width below sidebar | Full-width with 16px padding |
| ≥ 768px (`md` and above) | Fixed 256px left column | Fills remaining space | Centered, max-width 480px, 32px padding |

### Accessibility Preservation

All existing accessibility attributes remain unchanged:
- `role="alert"` on error messages
- `role="log"` on message containers  
- `aria-label="Chat rooms"` on room navigation
- `aria-label="Messages"` on message list
- `aria-live="assertive"` on error banners
- `aria-current="true"` on active room buttons
- `aria-hidden="true"` on decorative icons
- `htmlFor`/`id` pairs on all form labels and inputs
- Semantic HTML: `<nav>`, `<aside>`, `<main>`, `<header>`, `<time>`, `<ul>`, `<li>`
- `dateTime` attributes on `<time>` elements

## Data Models

This migration does not introduce new data models. The change is purely presentational — it replaces CSS class names in JSX with Tailwind utility classes. No state, props, GraphQL schemas, or storage mechanisms are affected.

### Configuration Model

The only "data" introduced is the CSS entry point file:

```
frontend/src/index.css
├── @import "tailwindcss"  (loads base + components + utilities)
└── (optional @theme block for custom values if needed)
```

No `tailwind.config.js` or `postcss.config.js` files are needed with Tailwind v4's Vite plugin approach.



## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Accessibility attributes and semantic structure preservation

*For any* component (LoginPage, RegisterPage, ChatPage, RoomList, MessageList, SubscriptionErrorBanner) rendered in any valid prop/state combination, the output DOM SHALL contain all expected accessibility attributes (`role`, `aria-label`, `aria-live`, `aria-current`, `aria-hidden`) and semantic HTML landmark elements (`<nav>`, `<main>`, `<aside>`, `<header>`, `<time>` with `dateTime`, `<ul>`, `<li>`) that were present before the migration.

**Validates: Requirements 11.1, 11.5**

### Property 2: Label-input association integrity

*For any* form component (LoginPage, RegisterPage) rendered in any valid state, every `<label>` element's `htmlFor` attribute value SHALL match exactly one `<input>` element's `id` attribute in the same rendered output, and no `id` value SHALL be duplicated.

**Validates: Requirements 11.2**

### Property 3: Focus indicators on interactive elements

*For any* rendered interactive element (button, input, or link) across all components in any valid state, the element's `className` SHALL include a Tailwind focus ring utility (`focus:ring` or `focus:outline-none focus:ring-2` pattern) ensuring keyboard focus visibility.

**Validates: Requirements 11.4**

### Property 4: Dark mode variant coverage

*For any* styled element across all components that has a light-mode background color class (`bg-*`) or text color class (`text-*`), the element SHALL also include a corresponding `dark:` variant class ensuring the UI adapts to OS dark mode preference.

**Validates: Requirements 12.2**

### Property 5: Message rendering structure consistency

*For any* message object with a senderId, text, and createdAt timestamp, when rendered by the MessageList component, the output SHALL contain the sender name in a `font-semibold` element, the message text in a normal-weight element, and the timestamp in a `text-xs` element with a muted color class — maintaining the visual hierarchy regardless of message content.

**Validates: Requirements 7.2**

## Error Handling

### Build Errors

| Scenario | Behavior |
|----------|----------|
| CSS entry point missing | Vite build fails with module-not-found error (non-zero exit code) |
| `@tailwindcss/vite` not installed | Vite config fails to resolve plugin import |
| Invalid CSS syntax in index.css | Tailwind compilation fails with syntax error in terminal |
| Tailwind class typo (e.g., `bg-blue-6000`) | No error — class is unused and absent from output (this is expected Tailwind behavior) |

### Runtime Errors

No new runtime errors are introduced by this migration. The styling layer is purely declarative CSS applied via class names. Existing error handling (Apollo GraphQL errors, form validation errors) remains unchanged.

### Graceful Degradation

- If Tailwind CSS fails to load (e.g., CSS blocked by network), the application renders with browser defaults (Preflight not applied). All interactive functionality remains intact.
- Components continue to render semantic HTML regardless of styling state — screen readers function normally even without CSS.

## Testing Strategy

### Unit Tests (Example-Based)

Unit tests verify specific scenarios and concrete outputs using React Testing Library:

| Test | Validates |
|------|-----------|
| LoginPage renders centered card with expected classes | Req 3.1 |
| LoginPage inputs have border and focus ring classes | Req 3.2 |
| LoginPage button shows disabled state during loading | Req 3.4 |
| LoginPage error displays in red | Req 3.5 |
| RegisterPage matches LoginPage styling pattern | Req 4.1 |
| ChatPage layout has two-column classes | Req 5.1 |
| ChatPage has h-screen | Req 5.2 |
| ChatPage has responsive flex direction | Req 5.3, 10.1, 10.2 |
| RoomList active button has distinct background | Req 6.2 |
| RoomList has overflow-y-auto | Req 6.7 |
| SubscriptionErrorBanner has amber background and flex layout | Req 8.1, 8.2 |
| No BEM patterns in rendered className values | Req 9.1 |
| No CSS files other than index.css exist in src/ | Req 2.4 |

### Property-Based Tests

Property-based tests verify universal properties across generated inputs using `fast-check`:

| Property | Min Iterations | Library |
|----------|---------------|---------|
| Property 1: Accessibility preservation | 100 | fast-check |
| Property 2: Label-input associations | 100 | fast-check |
| Property 3: Focus indicators | 100 | fast-check |
| Property 4: Dark mode coverage | 100 | fast-check |
| Property 5: Message structure | 100 | fast-check |

Each property test is tagged with:
```
// Feature: tailwind-ui-migration, Property N: <property text>
```

### Integration Tests

| Test | Validates |
|------|-----------|
| `npm run build` produces CSS output with used utility classes | Req 1.2 |
| Build output contains no unused/dead CSS (PurgeCSS via Tailwind) | Req 1.2 |
| Application renders correctly at 320px viewport width without horizontal scroll | Req 10.5 |

### Static Analysis

| Check | Validates |
|-------|-----------|
| Grep all `.tsx` files for `__` or `--` in className strings | Req 9.1 |
| Verify no global CSS files besides `index.css` | Req 2.4 |
| Audit Tailwind color pairings for WCAG AA contrast | Req 11.3 |

### Test Framework

- **Unit/Property tests**: Vitest (already compatible with Vite) + React Testing Library + fast-check
- **Static checks**: Custom lint rules or CI scripts
- **Visual/Integration**: Manual verification + optional Playwright for responsive testing

