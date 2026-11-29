# Flag an unsteady idle
Size: S

## Why
The team's idea 2: the old phone rides along on a test drive and turns the recording into plain findings. This rule
finds one of them: Unsteady idle. Each rule is a small pure function; the orchestrator combines them.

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
Create `src/lib/drive/rules/idle.ts` exporting:

```ts
export function checkIdle(recording: DriveRecording): DriveFinding | null
```

1. `idle` = samples with `speedKph === 0` (exactly 0, not missing) and `rpm` defined and `rpm > 400`.
   If fewer than 20, return `null`.
2. `mean` = mean rpm. `sd` = **population** standard deviation: `Math.sqrt(sum((rpm − mean)²) / count)`.
3. If `sd <= 80`, return `null`.
4. Return the **medium** finding `DRIVE-IDLE` "Unsteady idle", with `Math.round(sd)` and `Math.round(mean)` in the
   detail and evidence, exactly as in the test.

Start from this skeleton, write the file first, then run `npm run check` and fix what it reports:

```ts
import type { DriveFinding, DriveRecording } from "../types";

export function checkIdle(recording: DriveRecording): DriveFinding | null {
  // steps below
  return null;
}
```

Rules for the code:
- Start with `import type { DriveFinding, DriveRecording } from "../types";`. No other imports.
- Pure function: no React, DOM or Node APIs, no `Date.now()`, no randomness.
- Copy the text of titles, details, likely causes and evidence labels exactly from the test.

## Fixed file `tests/unit/drive/idle.test.ts`
```ts
// Drive rule: unsteady idle (team update, idea 2).
import { describe, it, expect } from "vitest";
import { checkIdle } from "@/lib/drive/rules/idle";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";

const drive = (samples: DriveSample[]): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: samples.length ? samples[samples.length - 1].t : 0,
  samples,
  dtcChecks: [],
});
const series = (count: number, f: (i: number) => Partial<DriveSample>): DriveSample[] =>
  Array.from({ length: count }, (_, i) => ({ t: i * 1_000, ...f(i) }));

describe("checkIdle", () => {
  it("flags idle speed swinging by more than 80 rpm", () => {
    // Alternates 600 and 800 rpm: mean 700, population standard deviation 100.
    const finding = checkIdle(drive(series(30, (i) => ({ speedKph: 0, rpm: i % 2 ? 800 : 600 }))));
    expect(finding).toEqual({
      id: "DRIVE-IDLE",
      severity: "medium",
      title: "Unsteady idle",
      detail:
        "Stopped with the engine running, the engine speed swung by about 100 rpm around 700 rpm. A healthy idle holds within about 50 rpm.",
      likelyCause: "Often a misfire, a vacuum leak or a dirty throttle body.",
      evidence: [
        { label: "Average idle", value: "700 rpm" },
        { label: "Variation (standard deviation)", value: "100 rpm" },
      ],
    });
  });

  it("is quiet for a steady idle, and at exactly 80 rpm of variation", () => {
    expect(checkIdle(drive(series(30, (i) => ({ speedKph: 0, rpm: 700 + (i % 3) - 1 }))))).toBeNull();
    expect(checkIdle(drive(series(30, (i) => ({ speedKph: 0, rpm: i % 2 ? 780 : 620 }))))).toBeNull();
  });

  it("only uses samples stopped (0 km/h) with the engine above 400 rpm, and needs 20", () => {
    const moving = series(40, (i) => ({ speedKph: 30, rpm: i % 2 ? 2500 : 1500 }));
    expect(checkIdle(drive(moving))).toBeNull();
    const engineOff = series(40, (i) => ({ speedKph: 0, rpm: i % 2 ? 0 : 300 }));
    expect(checkIdle(drive(engineOff))).toBeNull();
    const tooFew = series(19, (i) => ({ speedKph: 0, rpm: i % 2 ? 900 : 500 }));
    expect(checkIdle(drive(tooFew))).toBeNull();
    const noSpeed = series(40, (i) => ({ rpm: i % 2 ? 900 : 500 }));
    expect(checkIdle(drive(noSpeed))).toBeNull();
  });
});
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it).
- The only new file you write is `src/lib/drive/rules/idle.ts`.

## Claimed
By `DESKTOP-2GPTU6O` at 2026-11-28 22:53.

## Result
Merged from `task/2000-100_orch_drive-rule-idle_225330` by `DESKTOP-2GPTU6O`.
