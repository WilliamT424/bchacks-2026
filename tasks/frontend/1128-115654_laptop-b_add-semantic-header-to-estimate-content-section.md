# Add Semantic Header to Estimate Content Section

## Why
The queued task `standardize-heading-typography-on-findings-page` covers Findings, and `semantic-structure-for-customer-report-page` covers the Report page. The Estimate page is a critical part of the demo flow ("parts → estimate") but currently lacks a specific semantic header (e.g., `<h2>`). Screen readers need this to announce when the user moves from the diagnosis/findings to the cost summary, supporting Priority 5 Accessibility and Visual Polish goals.
## What to change
In `src/app/appraisal/[id]/estimate/page.tsx`, locate the main container displaying parts lists or cost summaries. Insert a descriptive heading element (e.g., `<h2>` with text "Estimated Repair Costs") before the first card or table, ensuring it follows valid heading hierarchy after the page title (`<h1>`).
## Done when
A visual inspection and Lighthouse Accessibility audit confirm a unique, descriptive `h2` tag exists within the Estimate section content, providing clear context for screen reader users navigating the demo flow.
