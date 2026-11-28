# Semantic Structure for Customer Report Page

## Why
Priority 5 (Accessibility) and Demo Goal ("plain-English report"). Customers need to navigate findings via screen readers without confusion from flat text or broken headers. Current queue focuses on Diagnosis Findings (`standardize-heading-typography-on-findings-page`), not the Shared Report view used for customers.
## What to change
Update `src/app/r/[token]/page.tsx`. Wrap report content in `<article>`, ensure single H1 ("Vehicle Inspection Summary"), section blocks use H2, and all links have accessible text content (not just icons). Add `aria-label` if buttons rely on text alone.
## Done when
Visual inspection confirms semantic markup and manual tab check passes heading order.
