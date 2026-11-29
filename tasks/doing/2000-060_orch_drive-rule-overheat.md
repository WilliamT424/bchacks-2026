# Flag an engine that ran hot
Size: S

## Why
The team's idea 2: the old phone rides along on a test drive and turns the recording into plain findings. This rule
finds one of them: Engine ran hot (coolant at or above 110 °C). Each rule is a small pure function; the orchestrator combines them.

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

## What to change
Create `src/lib/drive/rules/overheat.ts` exporting:

```ts
export function checkOverheat(recording: DriveRecording): DriveFinding | null
```

1. `temps` = samples that have `coolantC`. If none, return `null`.
2. `max` = highest `coolantC`. If `max < 110`, return `null`.
3. `at` = the **first** temp sample whose `coolantC === max`.
   `minutes` = `Math.round((at.t − recording.samples[0].t) / 60000)` (from the first sample of the whole recording).
4. Return the **high** finding `DRIVE-OVERHEAT` "Engine ran hot" exactly as in the test.

Start from this skeleton, write the file first, then run `npm run check` and fix what it reports:

```ts
import type { DriveFinding, DriveRecording } from "../types";

export function checkOverheat(recording: DriveRecording): DriveFinding | null {
  // steps below
  return null;
}
```

Rules for the code:
- Start with `import type { DriveFinding, DriveRecording } from "../types";`. No other imports.
- Pure function: no React, DOM or Node APIs, no `Date.now()`, no randomness.
- Copy the text of titles, details, likely causes and evidence labels exactly from the test.

## Fixed file `tests/unit/drive/overheat.test.ts`
```ts
// Drive rule: engine ran hot (team update, idea 2).
import { describe, it, expect } from "vitest";
import { checkOverheat } from "@/lib/drive/rules/overheat";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";

const drive = (samples: DriveSample[]): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: samples.length ? samples[samples.length - 1].t : 0,
  samples,
  dtcChecks: [],
});

describe("checkOverheat", () => {
  it("flags coolant at 112 °C with when it happened", () => {
    const samples: DriveSample[] = [
      { t: 0, coolantC: 60 },
      { t: 240_000, coolantC: 95 },
      { t: 480_000, coolantC: 112 },
      { t: 600_000, coolantC: 104 },
    ];
    expect(checkOverheat(drive(samples))).toEqual({
      id: "DRIVE-OVERHEAT",
      severity: "high",
      title: "Engine ran hot",
      detail: "The coolant reached 112 °C, 8 minutes into the drive. Above 110 °C risks engine damage.",
      likelyCause: "Often low coolant, a failing water pump, a stuck thermostat or a blocked radiator.",
      evidence: [{ label: "Highest coolant temperature", value: "112 °C" }],
    });
  });

  it("uses 110 °C as the line", () => {
    expect(checkOverheat(drive([{ t: 0, coolantC: 109 }]))).toBeNull();
    expect(checkOverheat(drive([{ t: 0, coolantC: 110 }]))?.severity).toBe("high");
  });

  it("counts minutes from the first sample of the recording, and reports the first time the peak was hit", () => {
    const samples: DriveSample[] = [
      { t: 60_000, rpm: 800 },
      { t: 180_000, coolantC: 115 },
      { t: 300_000, coolantC: 115 },
    ];
    expect(checkOverheat(drive(samples))?.detail).toBe(
      "The coolant reached 115 °C, 2 minutes into the drive. Above 110 °C risks engine damage.",
    );
  });

  it("is quiet without coolant readings", () => {
    expect(checkOverheat(drive([{ t: 0, rpm: 900 }]))).toBeNull();
    expect(checkOverheat(drive([]))).toBeNull();
  });
});
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it).
- The only new file you write is `src/lib/drive/rules/overheat.ts`.

## Claimed
By `laptop-a` at 2026-11-28 18:59.
