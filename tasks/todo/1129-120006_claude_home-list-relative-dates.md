# Show the time on today's and yesterday's appraisals
Size: S

GitHub issue #106.

## Why
The home list shows only the date, so several trade-ins done on the same day all read "Nov 29, 2026".

## Read first
- `src/app/page.tsx`: `formatDate(date)` and the row `detail` that uses it.
- The fixed test below.

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- Write the files first, then run `npm run check` once and fix what it reports.
- No new packages.

## What to change
1. Create `src/components/appraisalDate.ts` exporting:

```ts
export function appraisalDate(iso: string, now: Date): string
```

   - Let `d = new Date(iso)`. Compare calendar days in local time (`getFullYear`, `getMonth`, `getDate`), not 24-hour
     windows. "Yesterday" is the calendar day before `now` (build it with `new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)`).
   - `time = d.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" })`.
   - Same day as `now`: `"Today, " + time`. The day before: `"Yesterday, " + time`.
   - Anything else: `d.toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" })`.
   - Don't call `Date.now()` or `new Date()` without arguments inside it; `now` is passed in.
2. In `src/app/page.tsx`, delete `formatDate` and use `appraisalDate(appraisal.createdAt, new Date())` in its place.

## Fixed file `tests/unit/ui/appraisalDate.test.ts`
```ts
// Same-day appraisals on the home list are told apart by time (issue #106).
import { describe, expect, it } from "vitest";
import { appraisalDate } from "@/components/appraisalDate";

const now = new Date(2026, 10, 29, 16, 0); // Nov 29 2026, 4 p.m. local time
const at = (day: number, hour: number, minute: number) => new Date(2026, 10, day, hour, minute);
const time = (d: Date) => d.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" });

describe("appraisalDate", () => {
  it("shows the time for today", () => {
    const d = at(29, 9, 5);
    expect(appraisalDate(d.toISOString(), now)).toBe(`Today, ${time(d)}`);
  });

  it("counts just after midnight as today", () => {
    const d = at(29, 0, 1);
    expect(appraisalDate(d.toISOString(), now)).toBe(`Today, ${time(d)}`);
  });

  it("shows the time for yesterday, even late in the evening", () => {
    const d = at(28, 23, 59);
    expect(appraisalDate(d.toISOString(), now)).toBe(`Yesterday, ${time(d)}`);
  });

  it("shows the date for anything older", () => {
    const d = at(27, 12, 0);
    expect(appraisalDate(d.toISOString(), now)).toBe(
      d.toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" }),
    );
  });

  it("handles yesterday across a month boundary", () => {
    const d = new Date(2026, 10, 30, 20, 0);
    expect(appraisalDate(d.toISOString(), new Date(2026, 11, 1, 8, 0))).toBe(`Yesterday, ${time(d)}`);
  });
});
```

## Done when
- `npm run check` passes, including the fixed test (already written for you; don't edit it).
- You create `src/components/appraisalDate.ts` and change only `src/app/page.tsx`.
