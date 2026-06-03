# Requirements Document

## Introduction

Migrate the frontend application from unstyled HTML with BEM-class placeholders to a fully styled UI using Tailwind CSS. The current components (LoginPage, RegisterPage, ChatPage, RoomList, MessageList, SubscriptionErrorBanner, ProtectedRoute) render semantic HTML with BEM-style class names but have no corresponding CSS files — the UI is completely unstyled. This migration introduces Tailwind CSS as the styling framework, applies utility classes directly to components, and removes the unused BEM class names.

## Glossary

- **Tailwind_CSS**: A utility-first CSS framework that provides low-level utility classes applied directly to HTML elements for styling.
- **Build_Pipeline**: The Vite 6 build toolchain that compiles and bundles the frontend application.
- **Component**: A React functional component in the frontend source tree.
- **BEM_Class**: A CSS class name following Block-Element-Modifier naming convention (e.g., `room-list__button--active`) currently present in the markup but with no associated styles.
- **Responsive_Breakpoint**: A Tailwind CSS screen-size prefix (`sm`, `md`, `lg`, `xl`) that applies styles conditionally based on viewport width.
- **Dark_Mode**: An alternate color scheme activated by the user's operating system preference or a manual toggle.

## Requirements

### Requirement 1: Tailwind CSS Installation and Build Integration

**User Story:** As a developer, I want Tailwind CSS integrated into the Vite build pipeline, so that utility classes are compiled into production CSS automatically.

#### Acceptance Criteria

1. THE Build_Pipeline SHALL include Tailwind CSS as a PostCSS plugin configured via a `postcss.config` file at the frontend root, with a corresponding `tailwind.config` file that defines content paths and theme settings.
2. WHEN the `npm run build` command is executed, THE Build_Pipeline SHALL produce a minified CSS bundle containing only the utility classes used in the source files.
3. WHEN the `npm run dev` command is executed, THE Build_Pipeline SHALL apply Tailwind CSS utility classes with hot module replacement so changes are reflected without a full page reload.
4. THE Build_Pipeline SHALL scan all `.tsx`, `.ts`, and `.html` files under `frontend/src/` (and `frontend/index.html`) for Tailwind class usage.
5. IF the Tailwind CSS configuration file is missing or contains invalid syntax, THEN THE Build_Pipeline SHALL fail the build with a non-zero exit code and an error message indicating the configuration problem.

### Requirement 2: Global Styles and CSS Entry Point

**User Story:** As a developer, I want a single CSS entry point that loads Tailwind's base, components, and utilities layers, so that all components have access to the framework.

#### Acceptance Criteria

1. THE Build_Pipeline SHALL load a CSS entry point file that includes the Tailwind `@tailwind base`, `@tailwind components`, and `@tailwind utilities` directives in that order.
2. THE main application entry point (`main.tsx`) SHALL import the CSS entry point file as its first import statement so Tailwind styles are available to all components.
3. WHEN the CSS entry point is loaded, THE Build_Pipeline SHALL apply Tailwind's Preflight reset to normalize browser defaults across all components.
4. THE frontend source tree SHALL contain no other global CSS files that could conflict with or override Tailwind's utility classes.

### Requirement 3: Login Page Styling

**User Story:** As a user, I want the login page to be visually styled with clear form fields, readable labels, and a prominent submit button, so that I can authenticate comfortably.

#### Acceptance Criteria

1. THE LoginPage Component SHALL render a horizontally and vertically centered card layout with a maximum width of 480px, uniform padding on all sides, and a visible boundary (border or shadow) distinguishing the card from the page background.
2. THE LoginPage Component SHALL render form inputs with visible borders of at least 1px, internal padding of at least 8px, and a focus ring indicator that appears when the input receives keyboard or pointer focus.
3. THE LoginPage Component SHALL render the submit button with a background color that contrasts against the card background (minimum 3:1 contrast ratio), internal padding of at least 8px vertical and 16px horizontal, and a hover state that visibly changes the background shade.
4. WHILE the login mutation is in progress, THE LoginPage Component SHALL render the submit button with reduced opacity (no greater than 50%) or a visibly lighter background shade, the `disabled` attribute set, and the button label changed to indicate the in-progress state.
5. WHEN a login error occurs, THE LoginPage Component SHALL render the error message in a red or destructive-tone color that meets WCAG AA contrast ratio (4.5:1) against its background and is visually distinct from surrounding form labels and input text.
6. THE LoginPage Component SHALL render labels in a font size of at least 14px, positioned above their associated inputs with a vertical gap of at least 4px between the label and the input, and a vertical gap of at least 12px between consecutive form field groups.

### Requirement 4: Register Page Styling

**User Story:** As a user, I want the registration page to be visually styled consistently with the login page, so that the authentication experience feels cohesive.

#### Acceptance Criteria

1. THE RegisterPage Component SHALL render a vertically centered card layout with the same padding, maximum width constraint, input border and padding styles, button background and hover styles, and error display styles as the LoginPage Component.
2. THE RegisterPage Component SHALL render the optional email field with the same visible borders, padding, and focus ring indicators as required input fields.
3. WHEN a registration error occurs, THE RegisterPage Component SHALL render the error message in a contrasting color (red/destructive tone) that is visually distinct from surrounding content, matching the LoginPage Component error treatment.
4. WHILE the registration mutation is in progress, THE RegisterPage Component SHALL render the submit button with a visually muted appearance indicating the disabled state, matching the LoginPage Component loading state treatment.

### Requirement 5: Chat Page Layout

**User Story:** As a user, I want the chat page to display a sidebar with rooms and a main message area side by side, so that I can navigate rooms while viewing messages.

#### Acceptance Criteria

1. THE ChatPage Component SHALL render a two-column layout where the room sidebar occupies a fixed width of 256px (16rem) on the left and the message area fills the remaining horizontal space.
2. THE ChatPage Component SHALL fill the full viewport height using a CSS viewport-height constraint so that no outer page scroll appears when message content does not overflow the message area.
3. WHEN the viewport width is below the `md` Responsive_Breakpoint, THE ChatPage Component SHALL stack the sidebar above the message area in a single-column layout where the sidebar spans the full available width.
4. THE ChatPage Component SHALL render the room name in the message area header using a larger font size than the room description, and SHALL render the room description in a smaller, muted font color to visually differentiate the two.
5. IF no room is selected, THEN THE ChatPage Component SHALL render a centered placeholder text in a muted font color within the message area indicating the user should select a room.

### Requirement 6: Room List Styling

**User Story:** As a user, I want the room list to clearly show which room is selected, so that I always know my current context.

#### Acceptance Criteria

1. THE RoomList Component SHALL render each room as a clickable button element with vertical and horizontal padding and a background color change on hover.
2. WHEN a room is selected, THE RoomList Component SHALL render that room's button with a background color that differs from non-selected room buttons and that persists regardless of hover state, indicating the active state.
3. THE RoomList Component SHALL render room names in a medium or semi-bold font weight and room descriptions in a smaller font size with a lower-contrast text color relative to the room name.
4. WHILE rooms are loading, THE RoomList Component SHALL render the loading text in a lower-contrast text color centered within the room list container.
5. IF the rooms query fails, THEN THE RoomList Component SHALL render the error text in a red/destructive tone color with a `role="alert"` attribute preserved.
6. THE RoomList Component SHALL render a visible focus ring on room buttons when focused via keyboard navigation.
7. WHEN the number of rooms exceeds the available container height, THE RoomList Component SHALL render the room list within a vertically scrollable container so all rooms remain accessible.

### Requirement 7: Message List Styling

**User Story:** As a user, I want messages to be displayed in a scrollable list with clear sender identification and timestamps, so that I can follow the conversation.

#### Acceptance Criteria

1. THE MessageList Component SHALL render messages in a vertically scrollable container that fills the available height between the header and the message input area, with overflow content accessible via vertical scrolling.
2. THE MessageList Component SHALL render each message with the sender name in a bold or semi-bold font weight, the message text in normal weight, and the timestamp in a smaller font size (at least one Tailwind size step below the message text) using a reduced-contrast text color that is visually distinct from the primary message text while still meeting WCAG AA contrast requirements.
3. THE MessageList Component SHALL visually separate individual messages with vertical spacing of at least 8px between consecutive message items.
4. WHILE messages are loading, THE MessageList Component SHALL render the loading indicator in a reduced-contrast text color, centered both horizontally and vertically within the scrollable container.
5. WHEN the message list is empty, THE MessageList Component SHALL render the empty-state text in a reduced-contrast text color, centered both horizontally and vertically within the scrollable container.
6. IF the message history query fails, THEN THE MessageList Component SHALL render the error message in a contrasting color (red/destructive tone) that is visually distinct from surrounding content.
7. WHEN a new message is added to the list, THE MessageList Component SHALL automatically scroll the container to reveal the most recent message at the bottom.

### Requirement 8: Subscription Error Banner Styling

**User Story:** As a user, I want connection errors to be displayed in a prominent banner, so that I am aware when real-time updates are interrupted.

#### Acceptance Criteria

1. THE SubscriptionErrorBanner Component SHALL render as a full-width banner at the top of the chat page with a warning background color (amber/yellow tone) and horizontal padding of at least 16px and vertical padding of at least 12px.
2. THE SubscriptionErrorBanner Component SHALL render the warning icon and error text in a horizontal row with a gap between the icon and text, using a font color that meets WCAG AA contrast ratio (4.5:1) against the warning background.
3. IF no subscription error is present, THEN THE SubscriptionErrorBanner Component SHALL not render any visible banner element in the DOM.

### Requirement 9: BEM Class Removal

**User Story:** As a developer, I want all unused BEM-style class names removed from the components, so that the codebase does not contain dead references.

#### Acceptance Criteria

1. THE Component source files (all `.tsx` files under `frontend/src/`) SHALL contain no BEM-style class name strings in any `className` attribute or expression — specifically, no string literals or template literal segments containing double-underscore (`__`) or double-hyphen (`--`) BEM patterns.
2. THE Component source files SHALL use Tailwind CSS utility classes for all class-based visual styling; inline `style` props for dynamic computed values (e.g., programmatic positioning) are permitted but static visual properties SHALL be expressed as Tailwind utility classes.
3. WHEN a `className` attribute previously contained a conditional BEM modifier (e.g., a ternary selecting a `--active` variant), THE Component source file SHALL replace it with a conditional Tailwind utility class expression that produces the equivalent visual distinction.

### Requirement 10: Responsive Design

**User Story:** As a user, I want the application to be usable on both desktop and mobile viewports, so that I can chat from any device.

#### Acceptance Criteria

1. WHEN the viewport width is at or above the `md` Responsive_Breakpoint (768px), THE ChatPage Component SHALL render the sidebar and message area side by side.
2. WHEN the viewport width is below the `md` Responsive_Breakpoint, THE ChatPage Component SHALL render the sidebar and message area in a stacked single-column layout with the sidebar above the message area.
3. THE LoginPage and RegisterPage Components SHALL render their card layouts horizontally centered on all viewports, with horizontal padding of at least 16px on viewports below the `md` Responsive_Breakpoint and at least 32px on viewports at or above the `md` Responsive_Breakpoint.
4. WHILE the viewport width is below the `md` Responsive_Breakpoint, THE application SHALL render all interactive elements (buttons, inputs, list items) with a minimum tap target size of 44×44 CSS pixels.
5. THE application SHALL render all page content without horizontal overflow or horizontal scrolling on viewports 320px wide and above.

### Requirement 11: Accessibility Preservation

**User Story:** As a user who relies on assistive technology, I want the migration to preserve all existing accessibility attributes, so that the application remains usable with screen readers.

#### Acceptance Criteria

1. THE Component source files SHALL preserve all existing `role`, `aria-label`, `aria-live`, `aria-current`, and `aria-hidden` attributes with their original values and placement after the migration.
2. THE Component source files SHALL preserve all existing `htmlFor` and `id` associations between labels and inputs after the migration, ensuring each `htmlFor` value matches exactly one corresponding `id` on the associated input element.
3. THE Component source files SHALL maintain color contrast ratios of at least 4.5:1 for text smaller than 24px (or smaller than 18.67px if bold) and at least 3:1 for text at or above those thresholds, in both light and dark mode Tailwind color palettes.
4. THE Component source files SHALL apply Tailwind `focus:` or `focus-visible:` utilities to all interactive elements (buttons, inputs, and links) so that keyboard focus indicators are visible with at least a 3:1 contrast ratio against adjacent colors.
5. THE Component source files SHALL preserve all existing semantic HTML landmark elements (`<nav>`, `<main>`, `<aside>`, `<header>`) and semantic elements (`<time>` with `dateTime` attribute, `<ul>`, `<li>`) so that screen readers can navigate by landmark and interpret content structure.

### Requirement 12: Dark Mode Support

**User Story:** As a user, I want the chat application to respect my operating system's color scheme preference, so that the interface is comfortable to use in low-light environments.

#### Acceptance Criteria

1. THE Tailwind_CSS configuration SHALL enable the `media` dark mode strategy so dark variants activate based on the user's OS preference.
2. THE Component source files for LoginPage, RegisterPage, ChatPage, RoomList, MessageList, and SubscriptionErrorBanner SHALL include `dark:` variant utility classes for backgrounds, text, borders, and interactive element states (hover, focus, disabled) that maintain WCAG AA contrast ratios (4.5:1 for normal text, 3:1 for large text) against their dark background.
3. WHEN the operating system preference is set to dark mode, THE application SHALL render with dark backgrounds (Tailwind gray-800 or darker) and light text (Tailwind gray-200 or lighter) without requiring a page reload.
4. WHEN the operating system preference is set to dark mode, THE application SHALL render error messages and warning banners with dark-mode-adapted colors that remain visually distinct from surrounding content while maintaining WCAG AA contrast ratios.
