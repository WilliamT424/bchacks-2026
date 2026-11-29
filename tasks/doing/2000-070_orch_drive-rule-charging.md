# Check the charging voltage while driving
Size: S

## Why
The team's idea 2: the old phone rides along on a test drive and turns the recording into plain findings. This rule
finds one of them: Battery voltage dropped under load, not charging, or over-charging. Each rule is a small pure function; the orchestrator combines them.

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
Create `src/lib/drive/rules/charging.ts` exporting:

```ts
export function checkCharging(recording: DriveRecording): DriveFinding | null
```

1. `running` = samples with `rpm` defined and `rpm > 500` and `moduleV` defined. If fewer than 10, return `null`.
2. From their voltages take `min`, `max` and `avg` (the mean). Format volts as `` `${v.toFixed(1)} V` ``.
3. Check in this order and return the first that applies (all **medium**, id `DRIVE-CHARGING`):
   - `max > 15.0` → "Charging voltage too high".
   - `min < 12.8` → "Battery voltage dropped while driving". `at` = first running sample with `moduleV === min`;
     minutes = `Math.round((at.t − recording.samples[0].t) / 60000)`. Evidence: lowest, then average voltage.
   - `avg < 13.2` → "Charging voltage low".
4. Otherwise return `null`.

Start from this skeleton:

```ts
import type { DriveFinding, DriveRecording } from "../types";

export function checkCharging(recording: DriveRecording): DriveFinding | null {
  // steps below
  return null;
}
```

Rules for the code:
- Start with `import type { DriveFinding, DriveRecording } from "../types";`. No other imports.
- Pure function: no React, DOM or Node APIs, no `Date.now()`, no randomness.
- Copy the text of titles, details, likely causes and evidence labels exactly from the test.

## Fixed file `tests/unit/drive/charging.test.ts`
```ts
// Drive rule: charging voltage while the engine runs (team update, idea 2).
import { describe, it, expect } from "vitest";
import { checkCharging } from "@/lib/drive/rules/charging";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";

const drive = (samples: DriveSample[]): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: samples.length ? samples[samples.length - 1].t : 0,
  samples,
  dtcChecks: [],
});
/** One sample every 30 s, engine running at 1500 rpm unless `f` says otherwise. */
const series = (count: number, f: (i: number) => Partial<DriveSample>): DriveSample[] =>
  Array.from({ length: count }, (_, i) => ({ t: i * 30_000, rpm: 1500, ...f(i) }));

describe("checkCharging", () => {
  it("is quiet at a healthy 14.1 V", () => {
    expect(checkCharging(drive(series(20, () => ({ moduleV: 14.1 }))))).toBeNull();
  });

  it("flags over-charging above 15.0 V first", () => {
    expect(checkCharging(drive(series(20, (i) => ({ moduleV: i === 5 ? 15.3 : i === 6 ? 12.0 : 14.2 }))))).toEqual({
      id: "DRIVE-CHARGING",
      severity: "medium",
      title: "Charging voltage too high",
      detail: "While the engine ran, the voltage reached 15.3 V. Normal is 13.5–14.8 V.",
      likelyCause: "Often a faulty voltage regulator in the alternator.",
      evidence: [{ label: "Highest voltage", value: "15.3 V" }],
    });
  });

  it("flags a drop below 12.8 V with when it happened", () => {
    expect(checkCharging(drive(series(20, (i) => ({ moduleV: i === 10 ? 12.4 : 14.0 }))))).toEqual({
      id: "DRIVE-CHARGING",
      severity: "medium",
      title: "Battery voltage dropped while driving",
      detail: "The voltage fell to 12.4 V 5 minutes into the drive. Normal is 13.5–14.8 V with the engine running.",
      likelyCause: "Often a weak alternator or a loose belt.",
      evidence: [
        { label: "Lowest voltage", value: "12.4 V" },
        { label: "Average voltage", value: "13.9 V" },
      ],
    });
  });

  it("flags a low average below 13.2 V", () => {
    expect(checkCharging(drive(series(20, () => ({ moduleV: 13.0 }))))).toEqual({
      id: "DRIVE-CHARGING",
      severity: "medium",
      title: "Charging voltage low",
      detail: "While the engine ran, the voltage averaged 13.0 V. Normal is 13.5–14.8 V.",
      likelyCause: "Often a weak alternator or a worn battery.",
      evidence: [{ label: "Average voltage", value: "13.0 V" }],
    });
  });

  it("uses the exact lines: 15.0 V and 12.8 V are fine, 13.2 V average is fine", () => {
    expect(checkCharging(drive(series(20, (i) => ({ moduleV: i === 3 ? 15.0 : i === 4 ? 12.8 : 13.25 }))))).toBeNull();
  });

  it("ignores readings with the engine off or below 500 rpm, and needs 10 running readings", () => {
    const off = series(20, () => ({ rpm: 0, moduleV: 12.1 }));
    expect(checkCharging(drive(off))).toBeNull();
    const fewRunning = [...series(9, () => ({ moduleV: 12.0 })), ...series(5, () => ({ rpm: 400, moduleV: 12.0 }))];
    expect(checkCharging(drive(fewRunning))).toBeNull();
  });
});
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it).
- The only new file you write is `src/lib/drive/rules/charging.ts`.

## Claimed
By `DESKTOP-2GPTU6O` at 2026-11-28 22:49.
