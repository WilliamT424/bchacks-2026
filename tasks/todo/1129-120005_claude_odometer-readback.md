# Read the odometer back with thousands separators
Size: S

GitHub issue #105.

## Why
On a number pad, 14500 and 145000 look alike. A typo there creates a false odometer-mismatch red flag.

## Read first
- `src/app/appraisal/new/NewAppraisalForm.tsx`: the odometer field (`odometer` and `unit` state) and the hint under it,
  "Required. The scan compares it with what the car reports."
- The fixed test below.

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- Write the files first, then run `npm run check` once and fix what it reports.
- No new packages.

## What to change
1. Create `src/components/odometerReadback.ts` exporting:

```ts
export function odometerReadback(value: string, unit: "km" | "mi"): { text: string; high: boolean } | null
```

   - Trim `value`. Return `null` when it is empty, not a finite number, or not more than 0.
   - Round the number with `Math.round`. `text` is `rounded.toLocaleString("en-CA") + " " + unit`, e.g. `"145,000 km"`.
   - `high` is true when the rounded number is over 500000 for km, or over 310000 for mi.
   - Pure function: no React, DOM or Node APIs.
2. In `NewAppraisalForm.tsx`, add `const readback = odometerReadback(odometer, unit);` in the component body and,
   just above the existing "Required. ..." hint paragraph, render:

```tsx
{readback && (
  <p aria-live="polite" className="tnum mt-2 text-[15px] font-semibold">
    {readback.text}
    {readback.high && <span className="font-normal text-warn"> · That&apos;s very high. Check the dash again.</span>}
  </p>
)}
```

## Fixed file `tests/unit/ui/odometerReadback.test.ts`
```ts
// The new-appraisal form reads the odometer back so a missing or extra zero stands out (issue #105).
import { describe, expect, it } from "vitest";
import { odometerReadback } from "@/components/odometerReadback";

describe("odometerReadback", () => {
  it("shows nothing until there is a positive number", () => {
    expect(odometerReadback("", "km")).toBeNull();
    expect(odometerReadback("   ", "km")).toBeNull();
    expect(odometerReadback("abc", "km")).toBeNull();
    expect(odometerReadback("0", "km")).toBeNull();
    expect(odometerReadback("-5", "mi")).toBeNull();
  });

  it("adds thousands separators and the unit", () => {
    expect(odometerReadback("145000", "km")).toEqual({ text: "145,000 km", high: false });
    expect(odometerReadback("90000", "mi")).toEqual({ text: "90,000 mi", high: false });
    expect(odometerReadback("850", "km")).toEqual({ text: "850 km", high: false });
    expect(odometerReadback("1234.6", "km")).toEqual({ text: "1,235 km", high: false });
  });

  it("flags very high readings per unit", () => {
    expect(odometerReadback("500000", "km")?.high).toBe(false);
    expect(odometerReadback("500001", "km")?.high).toBe(true);
    expect(odometerReadback("310000", "mi")?.high).toBe(false);
    expect(odometerReadback("400000", "mi")?.high).toBe(true);
  });
});
```

## Done when
- `npm run check` passes, including the fixed test (already written for you; don't edit it).
- You create `src/components/odometerReadback.ts` and change only `src/app/appraisal/new/NewAppraisalForm.tsx`.
