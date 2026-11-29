# Export a drive recording as CSV
Size: S

## Why
The team wants to open a real recorded drive in a spreadsheet to tune the drive rules.

## Read first
- `src/lib/drive/types.ts`: `DriveRecording`, `DriveSample`. Read it; don't change it.
- The fixed test file below. You don't need PLAN.md.

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- Write the file first, then run `npm run check` once and fix what it reports.

## What to change
Create `src/lib/drive/csv.ts` exporting:

```ts
export function driveToCsv(recording: DriveRecording): string
```

- Header: `seconds,speedKph,rpm,coolantC,moduleV,loadPct,throttlePct,stftPct,ltftPct,mafGs`
- One row per sample. `seconds` is `(t / 1000).toFixed(1)`. The other columns are the sample's values as they are;
  a missing value is an empty cell (`0` is not missing).
- Lines are joined with `\n` and the text ends with `\n`.

Rules for the code: pure functions, no React, DOM or Node APIs, no `Date.now()`, no randomness. No new packages.

## Fixed file `tests/unit/drive/csv.test.ts`
```ts
// Drive recording as CSV, so the team can look at a real drive in a spreadsheet (team update, idea 2).
import { describe, it, expect } from "vitest";
import { driveToCsv } from "@/lib/drive/csv";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";

const drive = (samples: DriveSample[]): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: 0,
  samples,
  dtcChecks: [],
});
const HEADER = "seconds,speedKph,rpm,coolantC,moduleV,loadPct,throttlePct,stftPct,ltftPct,mafGs";

describe("driveToCsv", () => {
  it("gives only the header for an empty recording", () => {
    expect(driveToCsv(drive([]))).toBe(`${HEADER}\n`);
  });

  it("writes one row per sample in column order", () => {
    const full: DriveSample = { t: 1_500, mafGs: 3, speedKph: 50, rpm: 1800, coolantC: 90, moduleV: 14.1, loadPct: 30, throttlePct: 15, stftPct: -1.5, ltftPct: 2 };
    expect(driveToCsv(drive([full]))).toBe(`${HEADER}\n1.5,50,1800,90,14.1,30,15,-1.5,2,3\n`);
  });

  it("leaves missing readings empty and keeps zeros", () => {
    expect(driveToCsv(drive([{ t: 0, speedKph: 0 }, { t: 60_000, coolantC: 0 }]))).toBe(
      `${HEADER}\n0.0,0,,,,,,,,\n60.0,,,0,,,,,,\n`,
    );
  });
});
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it).
- The only new file you write is `src/lib/drive/csv.ts`.

## Claimed
By `DESKTOP-2GPTU6O` at 2026-11-28 22:59.

## Result
Merged from `task/2000-130_orch_drive-recording-csv_225909` by `DESKTOP-2GPTU6O`.
