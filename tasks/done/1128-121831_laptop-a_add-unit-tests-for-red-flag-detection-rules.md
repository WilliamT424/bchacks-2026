# Add Unit Tests for Red Flag Detection Rules

## Why
Priority 3 mandates missing tests for parsers and red-flag rules. While `add-playwright-test-for-the-hero-demo-flow` covers end-to-end UI behavior, unit tests validate the specific logic (e.g., "cleared codes under 10 miles ago") in isolation before integration. This ensures the demo flow's critical red flag ("codes cleared 9 miles ago") is mathematically correct and doesn't fail silently due to parsing edge cases.
## What to change
Create `tests/unit/red-flag-rules.test.ts`. Implement assertions for mock OBD response objects that verify: (1) Correct parsing of mileage data from response, (2) Triggering of "cleared code" flags when age threshold is met, and (3) Handling of edge cases like null values or malformed strings. Use existing Zod schemas if available to validate input shapes before rule logic runs.
## Done when
Vitest passes with new unit tests added for red-flag detection logic, confirming that specific OBD response structures trigger expected flags without network calls.

## Result
Built by hand on branch backend/handoff as part of task 0000-140: tests/unit/rules/redflags.test.ts
covers the cleared-code thresholds, null counters and every other rule on validated ScanResults.
