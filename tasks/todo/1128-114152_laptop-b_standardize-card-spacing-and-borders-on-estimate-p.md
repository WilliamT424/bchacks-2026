# Standardize Card Spacing and Borders on Estimate Page

## Why
Inconsistent padding between estimate line items breaks visual rhythm and reduces readability during the demo walkthrough. Uniform spacing also improves accessibility by ensuring clear separation of cost data, which is critical for user trust in financial estimates.
## What to change
Audit `src/app/appraisal/[id]/estimate/page.tsx`. Replace any hardcoded Tailwind classes (e.g., specific pixel padding/margins) with consistent design tokens from `src/styles/tokens.css` that match the spacing found on Findings and Diagnosis cards. Ensure background colors and borders align across all card sections.
## Done when
Visual inspection confirms uniform gaps between list items and the summary box; code audit shows no hard-coded pixel values or inconsistent utility classes remain on estimate card containers in `estimate/page.tsx`.
