# Enforce WCAA Contrast and ARIA on Diagnostic Alerts

## Why
The demo flow requires a visible red flag ("codes cleared...") which must be perceivable by all users during judging. Low contrast or missing ARIA roles can cause failure for visually impaired judges or screen reader testing, violating accessibility standards (WCAG 2.1 AA).
## What to change
Locate the component rendering diagnostic warnings (likely `src/app/scan/page.tsx` or a shared Alert component in `src/components`). Update Tailwind classes to ensure text/background contrast ratio >= 4.5:1 (e.g., use `bg-red-100 text-gray-900` instead of light red on white). Wrap content in `<div role="alert" aria-live="polite">`. Add visible focus ring styles (`focus-visible:ring-2`) to any interactive buttons near the alert.
## Done when
Manual inspection confirms high contrast ratio on red flags; DevTools DOM inspector shows `role="alert"` and `aria-live` attributes present on critical warning elements.

## Claimed
By `desktop` at 2026-11-28 18:23.
