# Add Global Skip Link to Main Content

## Why
Improves keyboard navigation and screen reader experience (WCAG 2.4.3) across all app routes. While focus rings are standardized globally, users still need a way to bypass repetitive navigation when starting an appraisal session. This ensures the demo flow is accessible for judges using assistive technology without requiring per-page changes.
## What to change
In `src/app/layout.tsx`, add a hidden-but-focusable anchor link (`<a href="#main" className="skip-link">Skip to content</a>`) before the `<body>` or in the header section. Ensure the primary container wrapping app content has an ID: `<main id="main">`. Hide the link visually until focused using Tailwind utilities (e.g., `sr-only` + `focus:not-sr-only`).
## Done when
Tab navigation starts on the skip link on page load, and focusing it moves focus directly to the main content section without tabbing through the header/navigation menu.
