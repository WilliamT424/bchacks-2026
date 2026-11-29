# Add runtime validation for scenario adapter and value ranges
Size: S
## Why
`src/lib/sim/scenario.ts` defines `latencyMs` as `[number, number]` (min, max) and `disconnectAfterCommands` as `number`, but nothing enforces that min ≤ max, that both are ≥ 0, or that `disconnectAfterCommands` is a positive integer. Likewise `fuelPct`, `loadPct`, `throttlePct` are typed `number` with no [0, 100] bound, and `rpm`, `speedKph`, `mafGs` can be negative. The mock transport (`src/lib/obd/transports/mock.ts`) reads these fields directly from the scenario object; a malformed JSON fixture (e.g. `"latencyMs": [500, 100]` or `"fuelPct": 150`) will silently produce a negative random latency or an out-of-range OBD byte, corrupting the demo scan with no error surfaced to the developer. A small `validateScenario` guard catches this at load time.

## Read first
- `src/lib/sim/scenario.ts` — the types you are validating (especially `adapter.behavior`, `ScenarioValues`, `supportedPids`).
- `src/lib/obd/transports/mock.ts` — how `latencyMs` and `disconnectAfterCommands` are consumed (to confirm the failure mode).
- `src/lib/demo/scenarios/cleared-jetta.json` — a real fixture, to confirm the shape that must pass validation.

## What to change
Create **`src/lib/sim/validate.ts`** exporting:

```ts
export interface ScenarioValidationError {
  path: string;        // e.g. "adapter.behavior.latencyMs"
  message: string;     // human-readable
}

export function validateScenario(s: Scenario): ScenarioValidationError[];
```

Checks (return an array; empty = valid):
1. `adapter.behavior.latencyMs` (if present): both elements ≥ 0 **and** first ≤ second.
2. `adapter.behavior.disconnectAfterCommands` (if present): integer ≥ 1.
3. `values.fuelPct`, `values.loadPct`, `values.throttlePct` (if present): 0 ≤ v ≤ 100.
4. `values.rpm`, `values.speedKph`, `values.mafGs` (if present): ≥ 0.
5. `values.moduleV` (if present): > 0.
6. `ecus[*].supportedPids` entries: each is exactly 2 characters matching `/^[0-9A-Fa-f]{2}$/`.

Do **not** modify `scenario.ts` or `mock.ts`.

Create **`tests/unit/sim/validate.test.ts`** with at least these cases:
- A valid scenario (copy the shape of `cleared-jetta.json`, trimmed) → `[]`.
- `latencyMs: [500, 100]` → one error at `adapter.behavior.latencyMs`.
- `disconnectAfterCommands: 0` → one error.
- `fuelPct: 150` → one error at `values.fuelPct`.
- `supportedPids: ["01", "XYZ"]` → one error naming the bad entry.
- All fields omitted (empty `values`, no `behavior`) → `[]` (nothing to flag).

## Done when
`npm run check` passes (typecheck + lint + `vitest run tests/unit/sim/validate.test.ts` green). The six test cases above all pass. No existing test is modified.

## Claimed
By `desktop` at 2026-11-29 00:35.

## Result
Merged from `task/1129-002105_local-orchestrator_add-runtime-validation-for-scenario-adapter-and-va_003536` by `desktop`.
