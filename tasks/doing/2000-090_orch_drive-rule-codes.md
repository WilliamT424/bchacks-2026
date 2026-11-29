# Flag trouble codes that appear during the drive
Size: S

## Why
The team's idea 2: the old phone rides along on a test drive and turns the recording into plain findings. This rule
finds one of them: A warning code came back during the drive. Each rule is a small pure function; the orchestrator combines them.

## Read first
Everything you need is in this file. **Do not list, search or explore directories**: Cline stops a run that repeats the
same command. The types below are already in `src/lib/drive/types.ts` (don't change that file):

```ts
export interface DriveSample {
  /** Milliseconds since the recording started. */
  t: number;
  speedKph?: number;
  rpm?: number;
  coolantC?: number;
  /** Control module voltage (PID 42), close to the battery and charging voltage. */
  moduleV?: number;
  loadPct?: number;
  throttlePct?: number;
  /** Short- and long-term fuel trim, bank 1 (PIDs 06 and 07). Positive means the computer is adding fuel. */
  stftPct?: number;
  ltftPct?: number;
  /** Mass air flow (PID 10), grams per second. */
  mafGs?: number;
}

export interface DriveDtcCheck {
  t: number;
  pending: string[];
  stored: string[];
}

export interface DriveRecording {
  schemaVersion: 1;
  startedAt: string;
  durationMs: number;
  samples: DriveSample[];
  dtcChecks: DriveDtcCheck[];
  /** Why recording stopped: the user stopped it, the link dropped, or it hit the time limit. */
  endedBy?: "stopped" | "disconnected" | "time-limit";
}

export interface DriveFinding {
  id: string;
  severity: DriveSeverity;
  title: string;
  detail: string;
  likelyCause?: string;
  evidence: Array<{ label: string; value: string }>;
}

export type DriveSeverity = "high" | "medium" | "info";
```

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- Write the file first, then run `npm run check` once and fix what it reports.

## What to change
Create `src/lib/drive/rules/codes.ts` exporting:

```ts
export function checkCodesDuringDrive(recording: DriveRecording): DriveFinding | null
```

1. If `recording.dtcChecks` has fewer than 2 checks, return `null`.
2. The first check is the baseline: every code in its `pending` or `stored`.
3. Go through the later checks in order; in each, go through `pending` then `stored`. Remember each code that is not in
   the baseline, with the `t` of the check where it first appeared (a `Map` keeps that order).
4. If none, return `null`. Minutes are `Math.round((t − first.t) / 60000)`.
5. Return the **high** finding `DRIVE-CODES` (no `likelyCause`: a code is a symptom, not a diagnosis). One code uses
   "A warning code came back during the drive" and "it"; several use "Warning codes came back during the drive" and
   "them". Codes are joined with `", "`. One evidence row per code: label = the code, value `first seen at {m} min`.

Start from this skeleton, write the file first, then run `npm run check` and fix what it reports:

```ts
import type { DriveFinding, DriveRecording } from "../types";

export function checkCodesDuringDrive(recording: DriveRecording): DriveFinding | null {
  // steps below
  return null;
}
```

Rules for the code:
- Start with `import type { DriveFinding, DriveRecording } from "../types";`. No other imports.
- Pure function: no React, DOM or Node APIs, no `Date.now()`, no randomness.
- Copy the text of titles, details, likely causes and evidence labels exactly from the test.

## Fixed file `tests/unit/drive/codes.test.ts`
```ts
// Drive rule: a warning code came back during the drive (team update, idea 2).
import { describe, it, expect } from "vitest";
import { checkCodesDuringDrive } from "@/lib/drive/rules/codes";
import type { DriveDtcCheck, DriveRecording } from "@/lib/drive/types";

const drive = (dtcChecks: DriveDtcCheck[]): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: 900_000,
  samples: [],
  dtcChecks,
});

describe("checkCodesDuringDrive", () => {
  it("flags a code that appeared after the start", () => {
    const finding = checkCodesDuringDrive(
      drive([
        { t: 0, pending: [], stored: [] },
        { t: 300_000, pending: [], stored: [] },
        { t: 420_000, pending: ["P0420"], stored: [] },
        { t: 600_000, pending: ["P0420"], stored: [] },
      ]),
    );
    expect(finding).toEqual({
      id: "DRIVE-CODES",
      severity: "high",
      title: "A warning code came back during the drive",
      detail: "P0420 appeared during the drive, the first 7 minutes in. The car hadn't reported it at the start.",
      evidence: [{ label: "P0420", value: "first seen at 7 min" }],
    });
  });

  it("lists several new codes in the order they appeared, pending or stored", () => {
    const finding = checkCodesDuringDrive(
      drive([
        { t: 60_000, pending: ["P0171"], stored: [] },
        { t: 240_000, pending: ["P0171", "P0300"], stored: [] },
        { t: 540_000, pending: ["P0300"], stored: ["P0301"] },
      ]),
    );
    expect(finding).toEqual({
      id: "DRIVE-CODES",
      severity: "high",
      title: "Warning codes came back during the drive",
      detail: "P0300, P0301 appeared during the drive, the first 3 minutes in. The car hadn't reported them at the start.",
      evidence: [
        { label: "P0300", value: "first seen at 3 min" },
        { label: "P0301", value: "first seen at 8 min" },
      ],
    });
  });

  it("ignores codes that were already there at the start, pending or stored", () => {
    expect(
      checkCodesDuringDrive(
        drive([
          { t: 0, pending: ["P0442"], stored: ["P0171"] },
          { t: 300_000, pending: ["P0171"], stored: ["P0442"] },
        ]),
      ),
    ).toBeNull();
  });

  it("needs a start check and at least one later check", () => {
    expect(checkCodesDuringDrive(drive([]))).toBeNull();
    expect(checkCodesDuringDrive(drive([{ t: 0, pending: ["P0420"], stored: [] }]))).toBeNull();
  });
});
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it).
- The only new file you write is `src/lib/drive/rules/codes.ts`.

## Claimed
By `laptop-b` at 2026-11-28 18:01.
