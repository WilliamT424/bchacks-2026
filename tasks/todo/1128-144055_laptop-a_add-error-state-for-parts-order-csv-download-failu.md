# Add Error State for Parts Order CSV Download Failure

## Why
Priority #4 requires missing error states to be addressed. The demo flow explicitly includes a "parts order CSV" step, but the queue only covers UI polish (`add-aria-labels-to-order-page-action-buttons`) and structure, not failure handling for this action. If generation fails (e.g., malformed data), the app must show an error message instead of crashing or displaying blank state to maintain demo integrity (Priority #1).
## What to change
Update `src/app/appraisal/[id]/order/page.tsx` to wrap CSV download logic in a try/catch block. Render a clear "Failed to generate order" UI state when failure occurs, keeping wording neutral and read-only compliant. Add one verification assertion to `tests/unit/smoke.test.ts` (mock the network/external calls) to ensure this error path renders correctly without hitting real services.
## Done when
The Order page displays an appropriate error message if CSV generation fails; the smoke test verifies this UI state appears on a mocked failure and the app does not crash or navigate unexpectedly.
