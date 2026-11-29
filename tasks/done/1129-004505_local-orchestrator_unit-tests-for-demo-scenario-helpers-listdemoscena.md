# Unit tests for demo scenario helpers (listDemoScenarios, getDemoScenario, demoScanAt)
Size: S
## Why
`src/lib/demo/index.ts` exports three functions that the demo flow and API routes depend on, but no unit test file imports them. A regression in `getDemoScenario` (wrong id → crash) or `demoScanAt` (mutating the shared scenario object) would break the demo silently. PLAN.md §9.2 defines these scenarios; §20 requires unit tests for pure helpers.

## Read first
- `src/lib/demo/index.ts` — the module under test (all three exported functions, the `DemoScenario` type, `DEMO_SCENARIO_IDS`)
- `src/lib/scan/types.ts` — `ScanResult` shape (fields `finishedAt`, `startedAt`, `durationMs`)
- `src/lib/demo/scenarios/cleared-jetta.json` — one concrete scan to assert against
- `tests/unit/rules/redflags.test.ts` — existing test style and imports (Vitest, `import { describe, it, expect } from "vitest"`)

## What to change
Create **one new file**: `tests/unit/demo/index.test.ts`.

Import from `src/lib/demo/index.ts`: `listDemoScenarios`, `getDemoScenario`, `demoScanAt`, `DEMO_SCENARIO_IDS`, `DEMO_NOTICE`.

Write three `describe` blocks:

1. **`listDemoScenarios`**
   - Returns an array of length 6.
   - Every element's `id` is a member of `DEMO_SCENARIO_IDS`; the set of ids equals the set in `DEMO_SCENARIO_IDS`.
   - Exactly one scenario has `hero === true` and its id is `"cleared-jetta"`.
   - The scenario with id `"failed-scan"` has `scan === null` and `failure !== null`.
   - Every other scenario has `scan !== null` and `failure === null`.
   - Every scenario has a non-empty `title`, `description`, `vehicleLabel`, and `userOdometerKm > 0`.

2. **`getDemoScenario`**
   - For each id in `DEMO_SCENARIO_IDS`, the returned object's `.id` matches the argument.
   - `getDemoScenario("")` returns `null`.
   - `getDemoScenario("nonexistent-id")` returns `null`.
   - `getDemoScenario("CLEARED-JETTA")` (wrong case) returns `null`.

3. **`demoScanAt`**
   - Given the `"clean-civic"` scenario and a fixed `Date` (e.g. `new Date("2025-01-15T10:00:00Z")`), the result's `finishedAt` equals that ISO string.
   - The result's `startedAt` equals `new Date(fixed.getTime() - result.durationMs).toISOString()`.
   - The result is a deep copy: mutate `result.finishedAt` and verify the original scenario's `scan.finishedAt` is unchanged.
   - Given the `"failed-scan"` scenario (where `scan` is `null`), `demoScanAt` returns `null`.
   - Calling `demoScanAt(scenario)` without a second argument returns a non-null result whose `finishedAt` is a valid ISO-8601 string (parseable by `Date`).

Do not modify any existing file. Do not add new dependencies.

## Done when
`npm run check` passes (typecheck + lint + `vitest run tests/unit/demo/index.test.ts` shows all tests green).

## Claimed
By `desktop` at 2026-11-29 00:54.

## Result
Merged from `task/1129-004505_local-orchestrator_unit-tests-for-demo-scenario-helpers-listdemoscena_005417` by `desktop`.
