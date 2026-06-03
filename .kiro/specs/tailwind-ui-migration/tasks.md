# Implementation Plan: Tailwind UI Migration

## Overview

Migrate the frontend from unstyled BEM-class markup to Tailwind CSS v4 utility classes. Install `tailwindcss` and `@tailwindcss/vite`, create the CSS entry point, restyle all components with utility classes (including dark mode and responsive variants), remove all BEM class names, and add property-based and unit tests to verify correctness.

## Tasks

- [x] 1. Install Tailwind CSS and configure build pipeline
  - [x] 1.1 Add Tailwind CSS dependencies and configure Vite plugin
    - Install `tailwindcss` (4.1.8) and `@tailwindcss/vite` (4.1.8) as exact-version dev dependencies
    - Register `@tailwindcss/vite` plugin in `frontend/vite.config.ts` alongside the existing `react()` plugin
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

  - [x] 1.2 Create CSS entry point and wire it into the application
    - Create `frontend/src/index.css` containing `@import "tailwindcss"`
    - Add `import './index.css'` as the first import in `frontend/src/main.tsx`
    - Remove any other global CSS files in `frontend/src/` that could conflict
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [ ] 2. Style authentication pages
  - [ ] 2.1 Style LoginPage with Tailwind utilities
    - Replace all BEM class names in `frontend/src/pages/LoginPage.tsx` with Tailwind utility classes
    - Apply centered card layout (min-h-screen, flex, max-w-[480px], padding, shadow, border)
    - Add input styling (borders, padding, focus ring), button styling (bg-blue-600, hover, disabled states)
    - Add error message styling (text-red-600), label spacing (space-y-4)
    - Include `dark:` variants for all background, text, and border colors
    - Include responsive padding (`px-4 md:px-8`, `p-6 md:p-8`)
    - Preserve all existing accessibility attributes (`htmlFor`/`id`, `role="alert"`)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 9.1, 9.3, 10.3, 11.1, 11.2, 12.2_

  - [ ] 2.2 Style RegisterPage with Tailwind utilities
    - Replace all BEM class names in `frontend/src/pages/RegisterPage.tsx` with Tailwind utility classes
    - Apply identical card layout, input, button, and error styling as LoginPage
    - Ensure optional email field has the same focus ring and border treatment as required fields
    - Include `dark:` variants and responsive padding matching LoginPage
    - Preserve all existing accessibility attributes
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 9.1, 9.3, 10.3, 11.1, 11.2, 12.2_

- [ ] 3. Style chat page layout and components
  - [ ] 3.1 Style ChatPage two-column layout
    - Replace all BEM class names in `frontend/src/pages/ChatPage.tsx` with Tailwind utility classes
    - Apply full-height viewport layout (`h-screen`, flex container)
    - Create two-column layout with sidebar (`w-full md:w-64`) and main area (`flex-1`)
    - Add responsive stacking (`flex-col md:flex-row`) for mobile viewports
    - Style header area with room name (font-semibold) and description (text-sm, muted color)
    - Style "select a room" placeholder (centered, muted text)
    - Include `dark:` variants for all backgrounds, borders, and text colors
    - Preserve all semantic HTML (`<main>`, `<aside>`, `<header>`) and ARIA attributes
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 9.1, 10.1, 10.2, 11.1, 11.5, 12.2_

  - [ ] 3.2 Style RoomList component
    - Replace all BEM class names in `frontend/src/components/RoomList.tsx` with Tailwind utility classes
    - Style room buttons with padding, hover background, focus ring, min-h-[44px] for tap targets
    - Add active/selected state (bg-blue-100 dark:bg-blue-900) with conditional class expression
    - Style room name (font-medium) and description (text-xs, muted color)
    - Add overflow-y-auto for scrollable room list
    - Style loading and error states (muted text, red for errors)
    - Include `dark:` variants for all interactive and decorative states
    - Preserve `aria-label="Chat rooms"`, `aria-current="true"`, `role="alert"` attributes
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 9.1, 9.3, 10.4, 11.1, 11.4, 12.2_

  - [ ] 3.3 Style MessageList component
    - Replace all BEM class names in `frontend/src/components/MessageList.tsx` with Tailwind utility classes
    - Style scrollable container (flex-1, overflow-y-auto, p-4)
    - Style message items (mb-2, sender font-semibold, text normal weight, timestamp text-xs muted)
    - Style loading, empty, and error states (centered, muted/red colors)
    - Include `dark:` variants for all text and background colors
    - Preserve `role="log"`, `aria-label="Messages"`, `<time>` with `dateTime`, `<ul>`/`<li>` structure
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 9.1, 11.1, 11.5, 12.2_

  - [ ] 3.4 Style SubscriptionErrorBanner component
    - Replace all BEM class names in `frontend/src/components/SubscriptionErrorBanner.tsx` with Tailwind utility classes
    - Apply full-width amber banner (bg-amber-100 dark:bg-amber-900, px-4 py-3, flex, gap-2)
    - Style text (text-amber-900 dark:text-amber-100, text-sm, font-medium)
    - Include `dark:` variants for background and text
    - Preserve `aria-live="assertive"`, `aria-hidden="true"` on icon
    - _Requirements: 8.1, 8.2, 8.3, 9.1, 11.1, 12.2, 12.4_

- [ ] 4. Checkpoint - Verify build and visual output
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. Add testing infrastructure and tests
  - [ ] 5.1 Set up testing dependencies
    - Install `jest` (29.x), `@types/jest` (29.x), `ts-jest` (29.x), `fast-check` (3.x), `@fast-check/jest` (2.x) as exact-version dev dependencies
    - Install `@testing-library/react` and `@testing-library/jest-dom` as exact-version dev dependencies
    - Install `jest-environment-jsdom` as exact-version dev dependency
    - Configure Jest in `frontend/package.json` or `jest.config.ts` for TypeScript + JSX transform
    - Add `"test"` script to `frontend/package.json`
    - _Requirements: (testing infrastructure)_

  - [ ]* 5.2 Write property test: Accessibility attributes preservation (Property 1)
    - **Property 1: Accessibility attributes and semantic structure preservation**
    - Generate random valid prop/state combinations for each component using fast-check arbitraries
    - Assert that rendered output contains all expected `role`, `aria-label`, `aria-live`, `aria-current`, `aria-hidden` attributes and semantic landmarks (`<nav>`, `<main>`, `<aside>`, `<header>`, `<time>`, `<ul>`, `<li>`)
    - Minimum 100 iterations
    - **Validates: Requirements 11.1, 11.5**

  - [ ]* 5.3 Write property test: Label-input association integrity (Property 2)
    - **Property 2: Label-input association integrity**
    - Generate random valid states for LoginPage and RegisterPage using fast-check arbitraries
    - Assert every `<label>` `htmlFor` matches exactly one `<input>` `id`, and no `id` is duplicated
    - Minimum 100 iterations
    - **Validates: Requirements 11.2**

  - [ ]* 5.4 Write property test: Focus indicators on interactive elements (Property 3)
    - **Property 3: Focus indicators on interactive elements**
    - Render all components in various states, query all interactive elements (button, input, a)
    - Assert each interactive element's className includes focus ring utilities (`focus:ring` or `focus:outline-none focus:ring-2`)
    - Minimum 100 iterations
    - **Validates: Requirements 11.4**

  - [ ]* 5.5 Write property test: Dark mode variant coverage (Property 4)
    - **Property 4: Dark mode variant coverage**
    - Render all components, query all elements with `bg-*` or `text-*` classes
    - Assert each styled element also includes a corresponding `dark:` variant class
    - Minimum 100 iterations
    - **Validates: Requirements 12.2**

  - [ ]* 5.6 Write property test: Message rendering structure consistency (Property 5)
    - **Property 5: Message rendering structure consistency**
    - Generate arbitrary message objects (senderId, text, createdAt) using fast-check
    - Assert rendered output contains sender in `font-semibold` element, message text in normal-weight element, timestamp in `text-xs` element with muted color
    - Minimum 100 iterations
    - **Validates: Requirements 7.2**

  - [ ]* 5.7 Write unit tests for component styling
    - Test LoginPage renders centered card with expected Tailwind classes
    - Test LoginPage inputs have border and focus ring classes
    - Test LoginPage button shows disabled:opacity-50 during loading
    - Test LoginPage error displays in text-red-600
    - Test RegisterPage matches LoginPage styling pattern
    - Test ChatPage has h-screen and responsive flex direction classes
    - Test RoomList active button has distinct bg-blue-100 background
    - Test RoomList has overflow-y-auto
    - Test SubscriptionErrorBanner has amber background and flex layout
    - Test no BEM patterns (`__` or `--`) exist in rendered className values
    - _Requirements: 3.1, 3.2, 3.4, 3.5, 4.1, 5.1, 5.2, 5.3, 6.2, 6.7, 8.1, 8.2, 9.1_

- [ ] 6. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- All dependencies use exact version pinning per workspace policy
- Tailwind v4 uses `@import "tailwindcss"` (not `@tailwind` directives) and `@tailwindcss/vite` plugin (not PostCSS config)
- Dark mode uses media strategy (OS preference) which is the Tailwind v4 default — no configuration needed

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1", "2.2", "3.1"] },
    { "id": 3, "tasks": ["3.2", "3.3", "3.4"] },
    { "id": 4, "tasks": ["5.1"] },
    { "id": 5, "tasks": ["5.2", "5.3", "5.4", "5.5", "5.6", "5.7"] }
  ]
}
```
