# Add Loading Indicator on Diagnosis Page

## Why
Priority 4 requires missing loading states; the demo flow stalls visually while waiting for AI diagnosis, confusing users/judges.
## What to change
Modify `src/app/appraisal/[id]/diagnosis/page.tsx` to show a "Analyzing..." spinner/text during data fetch from the diagnosis API (queued as `add-live-ai-diagnosis-with-cache`). Use Tailwind spinners or existing CSS tokens without new libraries. Ensure submit button is disabled while loading.
## Done when
Diagnosis page displays active loading state before results appear and transitions to content on success; matches design tokens for consistency.
