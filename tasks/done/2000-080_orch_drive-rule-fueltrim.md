# Check the fuel mixture at highway speed
Size: S

## Why
The team's idea 2: the old phone rides along on a test drive and turns the recording into plain findings. This rule
finds one of them: Fuel mixture lean or rich at highway speed. Each rule is a small pure function; the orchestrator combines them.

## Read first
- `src/lib/drive/types.ts`: `DriveRecording`, `DriveSample`, `DriveFinding`. Read it; don't change it.
- The fixed test file below. It checks every title, detail and label character for character, including `°`, `–` and `−`.
  You don't need PLAN.md.

## What to change
Create `src/lib/drive/rules/fuelTrim.ts` exporting:

```ts
export function checkFuelTrim(recording: DriveRecording): DriveFinding | null
```

1. `highway` = samples with `(speedKph ?? 0) >= 80` that have both `stftPct` and `ltftPct`. If fewer than 20, return `null`.
2. `avg` = mean of `stftPct + ltftPct` over those samples.
3. Evidence (one row): label "Average fuel trim at highway speed", value `` `${avg > 0 ? "+" : ""}${avg.toFixed(1)} %` ``.
4. `avg > 10` → **medium** `DRIVE-FUEL-TRIM` "Fuel mixture lean at highway speed" (detail uses `avg.toFixed(1)`).
   `avg < -10` → **medium** `DRIVE-FUEL-TRIM` "Fuel mixture rich at highway speed" (detail uses `Math.abs(avg).toFixed(1)`).
   Otherwise `null`.

Rules for the code:
- Start with `import type { DriveFinding, DriveRecording } from "../types";`. No other imports.
- Pure function: no React, DOM or Node APIs, no `Date.now()`, no randomness.
- Copy the text of titles, details, likely causes and evidence labels exactly from the test.

## Fixed file `tests/unit/drive/fuelTrim.test.ts`
```ts
// Drive rule: fuel mixture at highway speed (team update, idea 2).
import { describe, it, expect } from "vitest";
import { checkFuelTrim } from "@/lib/drive/rules/fuelTrim";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";

const drive = (samples: DriveSample[]): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: samples.length ? samples[samples.length - 1].t : 0,
  samples,
  dtcChecks: [],
});
const series = (count: number, f: (i: number) => Partial<DriveSample>): DriveSample[] =>
  Array.from({ length: count }, (_, i) => ({ t: i * 5_000, ...f(i) }));

describe("checkFuelTrim", () => {
  it("flags a lean mixture: short + long trim above +10 % at 80 km/h or more", () => {
    const samples = series(30, () => ({ speedKph: 100, stftPct: 4.7, ltftPct: 7.8 }));
    expect(checkFuelTrim(drive(samples))).toEqual({
      id: "DRIVE-FUEL-TRIM",
      severity: "medium",
      title: "Fuel mixture lean at highway speed",
      detail:
        "At highway speed the engine computer added 12.5 % extra fuel on average to keep the mixture right. More than 10 % points to a problem.",
      likelyCause: "Often a vacuum leak, a weak fuel pump or a dirty airflow (MAF) sensor.",
      evidence: [{ label: "Average fuel trim at highway speed", value: "+12.5 %" }],
    });
  });

  it("flags a rich mixture below −10 %", () => {
    const samples = series(30, () => ({ speedKph: 90, stftPct: -6, ltftPct: -6.5 }));
    expect(checkFuelTrim(drive(samples))).toEqual({
      id: "DRIVE-FUEL-TRIM",
      severity: "medium",
      title: "Fuel mixture rich at highway speed",
      detail:
        "At highway speed the engine computer took away 12.5 % fuel on average. More than 10 % points to a problem.",
      likelyCause: "Often a leaking injector, a faulty oxygen sensor or high fuel pressure.",
      evidence: [{ label: "Average fuel trim at highway speed", value: "-12.5 %" }],
    });
  });

  it("is quiet within ±10 %, including exactly 10", () => {
    expect(checkFuelTrim(drive(series(30, () => ({ speedKph: 100, stftPct: 5, ltftPct: 5 }))))).toBeNull();
    expect(checkFuelTrim(drive(series(30, () => ({ speedKph: 100, stftPct: -5, ltftPct: -5 }))))).toBeNull();
  });

  it("only counts samples at 80 km/h or more that have both trims", () => {
    const city = series(40, () => ({ speedKph: 50, stftPct: 15, ltftPct: 10 }));
    expect(checkFuelTrim(drive(city))).toBeNull();
    const missingLong = series(40, () => ({ speedKph: 100, stftPct: 25 }));
    expect(checkFuelTrim(drive(missingLong))).toBeNull();
    const mixed = [...city, ...series(20, () => ({ speedKph: 80, stftPct: 1, ltftPct: 1 }))];
    expect(checkFuelTrim(drive(mixed))).toBeNull();
  });

  it("needs 20 highway samples", () => {
    expect(checkFuelTrim(drive(series(19, () => ({ speedKph: 100, stftPct: 10, ltftPct: 10 }))))).toBeNull();
    expect(checkFuelTrim(drive(series(20, () => ({ speedKph: 100, stftPct: 10, ltftPct: 10 }))))?.title).toBe(
      "Fuel mixture lean at highway speed",
    );
  });
});
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it).
- The only new file you write is `src/lib/drive/rules/fuelTrim.ts`.

## Claimed
By `laptop-b` at 2026-11-28 17:46.

## Result
Merged from `task/2000-080_orch_drive-rule-fueltrim_174616` by `laptop-b`.
