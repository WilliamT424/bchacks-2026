# Add Error UI for AI Diagnosis Failure

## Why
The demo relies on the AI diagnosis step (§13). While `add-loading-indicator-on-diagnosis-page` (queued) addresses loading states, there is no specific error handling queued if the Anthropic API fails, times out, or returns a 500 error. This violates Priority 4 (Missing error states) and risks breaking the demo flow if network blips occur during the hackathon presentation.

## What to change
Update `src/app/appraisal/[id]/diagnosis/page.tsx` (or the service layer called by it). Wrap the `@anthropic-ai/sdk` call in a try/catch block. If an error occurs, render a neutral fallback message ("Unable to complete analysis") instead of leaving the spinner indefinitely or crashing. Add a corresponding unit test case in Vitest that mocks an API exception and verifies the error UI renders without throwing exceptions.

## Done when
- Diagnosis page displays "Unable to generate diagnosis" (or similar) when AI call throws/error.
- Unit test passes for mocked AI service failure scenario.
- No console errors or crashes occur during demo flow when simulating a network timeout on the AI step.
