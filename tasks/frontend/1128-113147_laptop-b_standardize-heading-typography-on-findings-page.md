# Standardize Heading Typography on Findings Page

## Why
Consistent heading sizes help screen readers distinguish section importance and reduce visual clutter for sighted users (Accessibility & Polish). This avoids manual sizing which drifts across edits.
## What to change
Open `src/app/appraisal/[id]/findings/page.tsx`. Replace hardcoded font-size classes on `<h1>` (Page Title) and `<h2>` (Section Headers) with Tailwind utility classes that match the values in `src/styles/tokens.css` (e.g., `text-3xl`, `text-xl`). Ensure visual hierarchy aligns with the rest of the app.
## Done when
Headings use token-matched sizes, and a visual check confirms consistent spacing and scale compared to other content sections on the page.
