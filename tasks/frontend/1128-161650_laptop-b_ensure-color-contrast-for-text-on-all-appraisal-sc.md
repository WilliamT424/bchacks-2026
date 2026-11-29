# ensure-color-contrast-for-text-on-all-appraisal-screens

## Why
Color accessibility must meet WCAG AA standards for users with visual impairments. Existing ARIA work doesn't cover contrast ratios between text and backgrounds. This is distinct from semantic structure (queued) or loading states (queued).

## What to change
Audit all appraisal route pages (/appraisal/[id]/connect, diagnosis, estimate, findings, order, scan). Ensure body text meets 4.5:1 ratio against background using existing design tokens in tokens.css. Update button text and link colors if needed. Keep changes minimal—adjust one or two hex codes max per screen.

## Done when
Browser DevTools contrast checker shows all UI text passes WCAG AA on light/dark modes. No new CSS files created; use existing token system.
