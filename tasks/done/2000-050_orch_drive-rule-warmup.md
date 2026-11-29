# Flag an engine that never warms up
Size: S

## Why
The team's idea 2: the old phone rides along on a test drive and turns the recording into plain findings. This rule
finds one of them: Engine never reached normal temperature (likely thermostat). Each rule is a small pure function; the orchestrator combines them.

## Read first
- `src/lib/drive/types.ts`: `DriveRecording`, `DriveSample`, `DriveFinding`. Read it; don't change it.
- The fixed test file below. It checks every title, detail and label character for character, including `°`, `–` and `−`.
  You don't need PLAN.md.

## What to change
Create `src/lib/drive/rules/warmup.ts` exporting:

```ts
export function checkWarmup(recording: DriveRecording): DriveFinding | null
```

1. `temps` = samples that have `coolantC`. If fewer than 2, return `null`.
2. `start` = first temp sample's `t`. `lengthMs` = last temp sample's `t` − `start`. `max` = highest `coolantC`.
   `minutes` = `Math.round(lengthMs / 60000)`.
3. If `lengthMs >= 600000` (10 min) and `max < 75`: return the **medium** finding `DRIVE-WARMUP`
   "Engine never reached normal temperature" (detail, likely cause and two evidence rows as in the test).
4. Otherwise, find the first temp sample with `coolantC >= 80`. If there is one and its `t − start > 900000` (15 min):
   return the **info** finding `DRIVE-WARMUP` "Engine slow to warm up" with `m = Math.round((t − start) / 60000)`.
5. Otherwise return `null`.

Rules for the code:
- Start with `import type { DriveFinding, DriveRecording } from "../types";`. No other imports.
- Pure function: no React, DOM or Node APIs, no `Date.now()`, no randomness.
- Copy the text of titles, details, likely causes and evidence labels exactly from the test.

## Fixed file `tests/unit/drive/warmup.test.ts`
```ts
// Drive rule: engine never reached normal temperature (team update, idea 2).
import { describe, it, expect } from "vitest";
import { checkWarmup } from "@/lib/drive/rules/warmup";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";

const drive = (samples: DriveSample[]): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: samples.length ? samples[samples.length - 1].t : 0,
  samples,
  dtcChecks: [],
});
/** One sample per `stepMs` for `count` samples. */
const series = (count: number, f: (i: number) => Partial<DriveSample>, stepMs = 60_000): DriveSample[] =>
  Array.from({ length: count }, (_, i) => ({ t: i * stepMs, ...f(i) }));

describe("checkWarmup", () => {
  it("flags a 12-minute drive that never passed 70 °C", () => {
    const finding = checkWarmup(drive(series(13, (i) => ({ coolantC: Math.min(70, 20 + i * 5) }))));
    expect(finding).toEqual({
      id: "DRIVE-WARMUP",
      severity: "medium",
      title: "Engine never reached normal temperature",
      detail: "During a 12-minute drive the coolant only reached 70 °C. A warm engine normally runs at 85–105 °C.",
      likelyCause: "Often a thermostat stuck open.",
      evidence: [
        { label: "Highest coolant temperature", value: "70 °C" },
        { label: "Drive length", value: "12 min" },
      ],
    });
  });

  it("says nothing about a drive shorter than 10 minutes", () => {
    expect(checkWarmup(drive(series(9, () => ({ coolantC: 40 }))))).toBeNull();
  });

  it("uses 75 °C as the line", () => {
    expect(checkWarmup(drive(series(13, (i) => ({ coolantC: i === 12 ? 75 : 60 }))))).toBeNull();
    expect(checkWarmup(drive(series(13, (i) => ({ coolantC: i === 12 ? 74 : 60 }))))?.severity).toBe("medium");
  });

  it("notes an engine that took more than 15 minutes to reach 80 °C", () => {
    const finding = checkWarmup(drive(series(20, (i) => ({ coolantC: i < 18 ? 60 + i : 85 }))));
    expect(finding).toEqual({
      id: "DRIVE-WARMUP",
      severity: "info",
      title: "Engine slow to warm up",
      detail: "The coolant took 18 minutes to reach 80 °C.",
      likelyCause: "Can be a thermostat opening early, or a very cold day.",
      evidence: [{ label: "Time to 80 °C", value: "18 min" }],
    });
  });

  it("is quiet for a normal warm-up", () => {
    expect(checkWarmup(drive(series(15, (i) => ({ coolantC: Math.min(90, 20 + i * 10) }))))).toBeNull();
  });

  it("ignores samples without a coolant reading and needs at least two", () => {
    expect(checkWarmup(drive([{ t: 0, rpm: 800 }, { t: 900_000, coolantC: 50 }]))).toBeNull();
    expect(checkWarmup(drive([]))).toBeNull();
  });

  it("measures the drive from the first to the last coolant reading", () => {
    const samples = [{ t: 0, rpm: 800 }, ...series(11, () => ({ coolantC: 50 }), 60_000).map((s) => ({ ...s, t: s.t + 300_000 }))];
    expect(checkWarmup(drive(samples))?.evidence[1]).toEqual({ label: "Drive length", value: "10 min" });
  });
});
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it).
- The only new file you write is `src/lib/drive/rules/warmup.ts`.

## Claimed
By `laptop-b` at 2026-11-28 17:37.

## Result
Merged from `task/2000-050_orch_drive-rule-warmup_173757` by `laptop-b`.
