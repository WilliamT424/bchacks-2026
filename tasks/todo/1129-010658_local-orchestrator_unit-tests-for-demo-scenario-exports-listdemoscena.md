# Unit tests for demo scenario exports (listDemoScenarios, getDemoScenario, demoScanAt, ScanFailureSchema)
Size: S
## Why
`src/lib/demo/index.ts` is the single source of truth for demo-mode data (PLAN.md §9.2). No unit test currently imports it. The three exported functions (`listDemoScenarios`, `getDemoScenario`, `demoScanAt`) and the `ScanFailureSchema` zod validator are exercised only indirectly through API routes, so a regression in shape, null-handling, or timestamp math would surface only in a full Playwright run. A focused unit test catches these early and documents the contract for the six scenarios.

## Read first
- `src/lib/demo/index.ts` (the file under test – all six exports)
- `src/lib/demo/scenarios/failed-scan.json` (shape of the failure fixture used by `ScanFailureSchema`)
- `src/lib/scan/types.ts` (the `ScanResult` type that `demoScanAt` returns)
- `tests/unit/` (existing test layout and import style)

## What to change
Create **one** new file: `tests/unit/demo/demo-index.test.ts`.

Import from `src/lib/demo/index.ts`:
`DEMO_NOTICE`, `DEMO_SCENARIO_IDS`, `ScanFailureSchema`, `listDemoScenarios`, `getDemoScenario`, `demoScanAt`.

Write `describe` blocks for each export:

1. **`DEMO_NOTICE` / `DEMO_SCENARIO_IDS`**
   - `DEMO_NOTICE` is a non-empty string containing "Demo data".
   - `DEMO_SCENARIO_IDS` has length 6 and includes `"cleared-jetta"` and `"failed-scan"`.

2. **`listDemoScenarios()`**
   - Returns an array of length 6.
   - Every element has a non-empty `id`, `title`, `vehicleLabel`, and `userOdometerKm > 0`.
   - Exactly one element has `hero === true` (the cleared-jetta).
   - The element with `id === "failed-scan"` has `scan === null` and `failure !== null`.
   - Every other element has `scan !== null` and `failure === null`.

3. **`getDemoScenario(id)`**
   - Normal: `getDemoScenario("clean-civic")` returns an object whose `id` is `"clean-civic"` and `expected.confidence` is `"high"`.
   - Edge: `getDemoScenario("failed-scan")` returns the scenario with `expected.outcome === "failed"`.
   - Invalid: `getDemoScenario("nonexistent-id")` returns `null`.
   - Invalid: `getDemoScenario("")` returns `null`.

4. **`ScanFailureSchema`**
   - Valid: parses `{ step: "connect", error: { code: "E100", message: "No response" } }` successfully.
   - Valid (optional field): parses the same object with `error.action: "Retry"` included.
   - Invalid: rejects `{ step: "connect" }` (missing `error`).
   - Invalid: rejects `{ step: "connect", error: { code: 42 } }` (wrong type for `code`).

5. **`demoScanAt(scenario, now)`**
   - Normal: call with the `clean-civic` scenario and a fixed `Date` (e.g. `new Date("2025-01-15T10:00:00Z")`). Assert the returned object is **not** the same reference as `scenario.scan`, that `finishedAt` equals the ISO string of the fixed date, and that `startedAt` is exactly `durationMs` milliseconds earlier.
   - Edge (null scan): call with the `failed-scan` scenario. Assert the return value is `null`.
   - Edge (default `now`): call with the `clean-civic` scenario and no second argument. Assert `finishedAt` is a valid ISO-8601 string (parseable by `Date` and not `NaN`).

Do **not** modify `src/lib/demo/index.ts` or any JSON fixture.

## Done when
`npm run check` passes (typecheck + lint + `vitest run tests/unit/demo/demo-index.test.ts` shows all tests green, 0 failures).
