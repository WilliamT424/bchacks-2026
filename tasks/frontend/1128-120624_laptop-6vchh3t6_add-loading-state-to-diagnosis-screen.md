# Add Loading State to Diagnosis Screen

## Why
The AI diagnosis step simulates processing time during the demo flow. Without visual feedback, judges perceive a frozen or crashed app while waiting for results (Priority 1/4). This loading state builds trust in the "AI ranking" value prop and prevents negative assumptions about connectivity issues.

## What to change
Update `src/app/appraisal/[id]/diagnosis/page.tsx`. Add a conditional rendering block that displays a Tailwind spinner (e.g., `<div className="animate-spin ...">`) while awaiting the diagnosis API response or state update. Include `aria-busy="true"` on the main section for accessibility compliance with Priority 5, ensuring screen readers announce the busy status without blocking other safe UI interactions.

## Done when
The Diagnosis page shows a visible loading spinner and sets accessibility attributes during the simulated AI processing interval, confirming progress to judges before rendering the final report.
