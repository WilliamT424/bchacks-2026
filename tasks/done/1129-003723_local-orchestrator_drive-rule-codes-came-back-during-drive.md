# Drive rule: codes came back during drive
Size: S
## Why
PLAN.md §11 (red flags) and §20 (testing). The hero demo narrative is "codes cleared 9 miles ago, P0420 still in memory." The other four drive rules (warmup, ranHot, fuelTrim, idle) are done; this is the fifth and most narratively important one. `drive/analyze.ts` (orchestrator, building: c6) will call this rule, so it must exist and be tested before that wiring lands.

## Read first
- `src/lib/drive/types.ts` — `DriveRecording`, `DriveSample`, `DriveFinding` shapes
- `src/lib/drive/rules/ranHot.ts` — the pattern to mirror (exported function, threshold constant, finding construction)
- `src/lib/drive/schema.ts` — zod schema for a sample's `dtcs` field (array of hex strings)
- `src/lib/drive/rules/warmup.ts` — another example of a rule that compares first-sample state to later samples

## What to change
Create **one new file** `src/lib/drive/rules/codesCameBack.ts`:

```ts
import type { DriveRecording, DriveFinding } from "../types";

/**
 * PLAN.md §11 – flag DTCs that were absent in the first sample
 * but appear in any later sample (i.e. "codes came back").
 * Returns null when no such code is found.
 */
export function codesCameBack(recording: DriveRecording): DriveFinding | null;
```

Logic (keep it to ~25 lines):
1. `const initial = new Set(recording.samples[0]?.dtcs ?? [])`.
2. Walk `recording.samples` from index 1 onward. For each sample, for each code in `sample.dtcs`, if the code is **not** in `initial`, record `{ code, sampleIndex, timestamp: sample.t }` and break out (first reappearance wins).
3. If a reappearance was found, return a `DriveFinding` with:
   - `rule: "codes-came-back"`
   - `severity: "high"`
   - `message: \`Code ${code} was not present at drive start but appeared at t=${timestamp}s.\``
   - `evidence: { code, sampleIndex, timestamp }`
4. Otherwise return `null`.

Create **one test file** `tests/unit/drive/rules/codesCameBack.test.ts` with three cases:
- **Hero**: first sample `dtcs: []`, sample at index 4 has `dtcs: ["P0420"]` → finding returned, `evidence.code === "P0420"`, `severity === "high"`.
- **Clean**: every sample has the same `dtcs: ["P0117"]` → returns `null`.
- **Present throughout**: first sample `dtcs: ["P0420"]`, later samples also have `"P0420"` → returns `null` (not a "came back" event).

## Done when
`npm run check` passes (typecheck + lint + vitest). The three test cases above are green. No other files are modified.

## Claimed
By `desktop` at 2026-11-29 00:46.

## Result
Merged from `task/1129-003723_local-orchestrator_drive-rule-codes-came-back-during-drive_004615` by `desktop`.
