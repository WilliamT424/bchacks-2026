# Drive rule: ran hot (coolant temp sustained above threshold)
Size: S
## Why
PLAN.md §10 (scan) and the orchestrator plan's drive-analysis critical path. The other three drive rules (warmup, fuelTrim, idle) are done; "ran hot" (queue item 2000-060) is still missing. `drive/analyze.ts` (building: c6) will import this rule, so it must exist first. The hero demo drive (`sim/drives.ts`) includes a segment where coolant climbs to 124 °C for ~6 samples, so this rule will fire on the demo and give the customer a concrete finding.

## Read first
- `src/lib/drive/types.ts` — `DriveSample`, `DriveFinding`, PID index constants (PID 05 = coolant temp, index 4 in the sample array).
- `src/lib/drive/rules/warmup.ts` — the exact shape a rule function must return (`DriveFinding | null`, severity, `pid`, `message`, `samples` slice).
- `src/lib/drive/rules/idle.ts` — second example of the pattern (threshold + consecutive-sample window).
- `tests/unit/drive/warmup.test.ts` — test structure, fixture style, and how samples are built inline.

## What to change
Create **one** new source file and **one** new test file. Do not modify any existing file.

1. **`src/lib/drive/rules/ranHot.ts`**
   Export a single function:
   ```ts
   export function detectRanHot(samples: DriveSample[]): DriveFinding | null
   ```
   Logic:
   - Walk the samples in order. Track a running count of consecutive samples where `sample.pids[4]` (coolant temp, °C) is **≥ 120**.
   - If the consecutive count reaches **5 or more**, return a `DriveFinding`:
     - `severity: "warning"`
     - `pid: 0x05`
     - `message: "Coolant temperature stayed above 120 °C for an extended period."`
     - `samples`: the slice of the 5+ consecutive hot samples.
   - If no such window exists, return `null`.
   - If `samples.length < 5`, return `null` immediately.
   - Treat a `null` or `undefined` PID value as "not hot" (reset the counter).

2. **`tests/unit/drive/ranHot.test.ts`**
   Write at least four `it` blocks:
   - **Fires:** 7 consecutive samples at 122 °C → returns a finding with `severity "warning"`, `pid 0x05`, and `samples.length === 7`.
   - **Does not fire (too short):** 4 consecutive samples at 125 °C → returns `null`.
   - **Does not fire (below threshold):** 6 consecutive samples at 119 °C → returns `null`.
   - **Resets on gap:** 3 samples at 121 °C, then 1 sample at 90 °C, then 3 samples at 121 °C → returns `null` (no window of 5).
   - **Null PID resets:** 2 samples at 122 °C, 1 sample with `pids[4] = null`, 3 samples at 122 °C → returns `null`.

   Build samples inline (array of `DriveSample` objects) the same way `warmup.test.ts` does. No network, no fixtures from disk.

## Done when
`npm run check` passes: TypeScript strict compiles, ESLint is clean, and `npx vitest run tests/unit/drive/ranHot.test.ts` shows all 5 tests green.

## Claimed
By `desktop` at 2026-11-29 00:29.

## Result
Merged from `task/1129-001543_local-orchestrator_drive-rule-ran-hot-coolant-temp-sustained-above-th_002906` by `desktop`.
