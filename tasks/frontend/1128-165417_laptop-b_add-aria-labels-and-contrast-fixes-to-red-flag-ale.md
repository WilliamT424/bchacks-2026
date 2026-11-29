# Add ARIA Labels and Contrast Fixes to Red Flag Alert

## Why
The demo flow requires displaying "red flags" (e.g., cleared codes) clearly. Screen reader users must perceive these warnings beyond color alone, and visual contrast must meet WCAG AA standards for readability on small Android screens.
## What to change
1. Locate the red flag/diagnosis component in `src/app/scan/[id]/page.tsx` (or equivalent UI container).
2. Wrap content in `<div role="alert" aria-live="polite">`.
3. Update Tailwind classes: replace light background/warn colors with dark text on light bg or vice versa to ensure 4.5:1 contrast ratio for borders and icons.
4. Ensure all icon-only indicators have `aria-label` describing the specific code status (e.g., "Warning: Code P0420").
## Done when
Playwright test verifies screen reader announces "Alert" + code details; visual check confirms text passes WCAG AA contrast ratio on white/dark backgrounds.
