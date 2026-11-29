# Validate a saved drive recording
Size: S

## Why
A drive recording is saved as JSON. It must be checked before the app reads it back.

## Read first
- `src/lib/drive/types.ts`: `DriveRecording`, `DriveSample`. Read it; don't change it.
- `src/lib/scan/types.ts`: shows how zod is used here (`import { z } from "zod/v4"`).
- The fixed test file below. You don't need PLAN.md.

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- Write the file first, then run `npm run check` once and fix what it reports.

## What to change
Create `src/lib/drive/schema.ts` exporting:

```ts
export function parseDriveRecording(input: unknown): DriveRecording | null
```

Use a zod schema (`safeParse`) matching `DriveRecording` exactly. Return the parsed data, or `null` if it doesn't match.
- `schemaVersion` is the literal `1`; `startedAt` is a string; `durationMs` and every `t` are numbers of 0 or more.
- Every other sample field is an optional number.
- Each check has `t`, `pending: string[]` and `stored: string[]`.
- `endedBy` is optional: `"stopped"`, `"disconnected"` or `"time-limit"`.
- Unknown fields are dropped (zod's default for `z.object`).

Rules for the code: pure functions, no React, DOM or Node APIs, no `Date.now()`, no randomness. No new packages.

## Fixed file `tests/unit/drive/schema.test.ts`
```ts
// Checks a saved drive recording before the app trusts it (team update, idea 2).
import { describe, it, expect } from "vitest";
import { parseDriveRecording } from "@/lib/drive/schema";

const valid = {
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: 2_000,
  samples: [
    { t: 0, speedKph: 0, rpm: 700, coolantC: -10, moduleV: 14.1, loadPct: 20, throttlePct: 15, stftPct: -1.5, ltftPct: 2, mafGs: 3 },
    { t: 1_000 },
  ],
  dtcChecks: [{ t: 0, pending: ["P0420"], stored: [] }],
  endedBy: "stopped",
};

describe("parseDriveRecording", () => {
  it("returns a valid recording unchanged", () => {
    expect(parseDriveRecording(valid)).toEqual(valid);
    expect(parseDriveRecording(JSON.parse(JSON.stringify(valid)))).toEqual(valid);
  });

  it("allows endedBy to be left out", () => {
    const { endedBy, ...open } = valid;
    expect(endedBy).toBe("stopped");
    expect(parseDriveRecording(open)).toEqual(open);
  });

  it("drops fields it doesn't know", () => {
    expect(parseDriveRecording({ ...valid, customerName: "x", samples: [{ t: 0, extra: 1 }] })).toEqual({
      ...valid,
      samples: [{ t: 0 }],
    });
  });

  it.each([
    ["undefined", undefined],
    ["null", null],
    ["a string", "{}"],
    ["another schema version", { ...valid, schemaVersion: 2 }],
    ["a missing sample list", { ...valid, samples: undefined }],
    ["a negative duration", { ...valid, durationMs: -1 }],
    ["a sample without t", { ...valid, samples: [{ speedKph: 5 }] }],
    ["a negative t", { ...valid, samples: [{ t: -1 }] }],
    ["a text reading", { ...valid, samples: [{ t: 0, rpm: "700" }] }],
    ["a NaN reading", { ...valid, samples: [{ t: 0, rpm: NaN }] }],
    ["a check without stored codes", { ...valid, dtcChecks: [{ t: 0, pending: [] }] }],
    ["an unknown end reason", { ...valid, endedBy: "crashed" }],
  ])("returns null for %s", (_name, input) => {
    expect(parseDriveRecording(input)).toBeNull();
  });
});
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it).
- The only new file you write is `src/lib/drive/schema.ts`.

## Claimed
By `DESKTOP-2GPTU6O` at 2026-11-28 22:57.

## Result
Merged from `task/2000-120_orch_parse-saved-drive-recording_225728` by `DESKTOP-2GPTU6O`.
