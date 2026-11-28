# Add Unit Tests for Estimate Calculation Logic

## Why
Priority 3 explicitly lists missing tests for "estimate math". The queue includes `add-estimate-calculation` and `build-estimate-screen`, but lacks a dedicated unit test task for the underlying calculation utility logic. Validating cost accuracy now prevents demo breaks later. It adheres to Safety Rules by ensuring no network calls are made during testing.

## What to change
Create `tests/unit/estimate.test.ts`. Import existing estimate calculation functions (e.g., from `src/lib/estimate` or similar). Mock inputs such as parts list, labor config, and AI diagnosis confidence using static JSON objects. Assert that total price, tax, and breakdown outputs match expected values for standard cases and edge cases (e.g., empty parts list, zero labor cost). Ensure no environment variables with secrets are accessed in the test file itself.

## Done when
Tests pass locally via `npm run check` or Vitest. Code coverage tool shows >0% coverage on the estimate calculation logic. No console errors occur regarding network access or undefined inputs during execution.

## Result
Done by hand on branch backend/person4, merged into claude/hackathon-frontend-setup-4tr7zv (17d0757).
