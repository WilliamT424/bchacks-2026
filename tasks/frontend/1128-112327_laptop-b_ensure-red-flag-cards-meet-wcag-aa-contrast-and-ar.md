# Ensure Red Flag Cards Meet WCAG AA Contrast and ARIA Requirements

## Why
This task prioritizes Accessibility Priority 5 and Demo Flow Criticality. The "Cleared Code" red flag is the primary value proposition of the app; it must be visually distinct for all users, including those with visual impairments or using high-contrast themes. While global focus rings are queued elsewhere, color contrast on status alerts is a separate accessibility requirement essential for the demo flow to work correctly.
## What to change
In `src/app/appraisal/[id]/findings/page.tsx`, update the CSS classes applied to "Cleared Code" or error status cards to ensure text/background contrast ratios meet WCAG AA (4.5:1). Add an `aria-label` attribute to these card containers that describes the severity of the flag (e.g., "Warning: Codes were cleared recently"). Verify changes against a color contrast checker.
## Done when
The red-flag cards display sufficient text contrast on both light and dark modes, and screen readers announce the warning status clearly without needing visual inspection alone.
