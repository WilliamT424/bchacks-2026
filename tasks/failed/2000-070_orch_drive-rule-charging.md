# Check the charging voltage while driving
Size: S

## Why
The team's idea 2: the old phone rides along on a test drive and turns the recording into plain findings. This rule
finds one of them: Battery voltage dropped under load, not charging, or over-charging. Each rule is a small pure function; the orchestrator combines them.

## Read first
- `src/lib/drive/types.ts`: `DriveRecording`, `DriveSample`, `DriveFinding`. Read it; don't change it.
- The fixed test file below. It checks every title, detail and label character for character, including `°`, `–` and `−`.
  You don't need PLAN.md.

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
By `laptop-b` at 2026-11-28 17:43.

## Result
Code is on `task/2000-070_orch_drive-rule-charging_174335`. Worker: `laptop-b`.

```

up to date in 2s

> trade-in-truth@0.1.0 check
> npm run typecheck && npm run lint && npm run test


> trade-in-truth@0.1.0 typecheck
> tsc --noEmit

tests/unit/drive/charging.test.ts(3,31): error TS2307: Cannot find module '@/lib/drive/rules/charging' or its corresponding type declarations.
check failed: npm run check

```

End of the Cline output:

```
          
 --------       ...[0m
[2m[thinking] [0m[2mThe[0m[2m file[0m[2m exists[0m[2m and[0m[2m the[0m[2m test[0m[2m is[0m[2m importing[0m[2m from[0m[2m '@/[0m[2mlib[0m[2m/dr[0m[2mive[0m[2m/rules[0m[2m/[0m[2mcharging[0m[2m'[0m[2m which[0m[2m should[0m[2m resolve[0m[2m to[0m[2m '[0m[2mC[0m[2m:/[0m[2mUsers[0m[2m/m[0m[2moch[0m[2mi[0m[2m/Desktop[0m[2m/B[0m[2mCH[0m[2macks[0m[2m [0m[2m2[0m[2m6[0m[2m/b[0m[2mch[0m[2macks[0m[2m-[0m[2m2[0m[2m0[0m[2m2[0m[2m6[0m[2m/src[0m[2m/lib[0m[2m/dr[0m[2mive[0m[2m/rules[0m[2m/[0m[2mcharging[0m[2m.ts[0m[2m',[0m[2m but[0m[2m vit[0m[2mest[0m[2m can[0m[2m't[0m[2m find[0m[2m it[0m[2m -[0m[2m let[0m[2m me[0m[2m check[0m[2m if[0m[2m there[0m[2m's[0m[2m a[0m[2m ts[0m[2mconfig[0m[2m.json[0m[2m in[0m[2m the[0m[2m tests[0m[2m directory[0m[2m that[0m[2m might[0m[2m be[0m[2m affecting[0m[2m module[0m[2m resolution[0m[2m.[0m
[36m[run_commands][0m Get-ChildItem -Path "C:\Users\mochi\Desktop\BCHacks 26\bchacks-2026" -Filter "tsconfig.json" | Select-Object FullName
[2m[abort] aborted by another client[0m
```
