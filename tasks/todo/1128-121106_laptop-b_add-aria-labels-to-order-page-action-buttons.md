# Add ARIA Labels to Order Page Action Buttons

## Why
The demo flow requires downloading the parts order CSV and sharing the customer report link (Priority 1). If these actions are implemented as icon-only buttons, screen reader users cannot identify the purpose of the interaction without descriptive labels (WCAG 2.4.6 Headings and Labels / 4.1.2 Name, Role, Value). This ensures the final step of the appraisal flow is accessible.
## What to change
In `src/app/appraisal/[id]/order/page.tsx`, locate all interactive elements used for downloading the CSV or sharing the report link. Ensure they contain visible text content (e.g., "Download Order") or add explicit `aria-label` attributes describing the action if icons are used. Verify that keyboard focus states (handled by queued task) are accompanied by these labels in dev tools.
## Done when
All interactive elements on the order page have descriptive accessible names (text content or aria-labels), verified manually with a screen reader simulation and confirmed in the accessibility checklist for the app.
