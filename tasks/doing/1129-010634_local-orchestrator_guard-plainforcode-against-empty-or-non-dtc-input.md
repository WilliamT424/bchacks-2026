# Guard plainForCode against empty or non-DTC input
Size: S
## Why
`plainForCode("")` and `plainForCode("XYZ")` both fall through every branch in `areaFor` and return `{ title: "a fault in an engine or transmission system (a maker-specific code)", … }`. A parser that yields an empty string for "no code present" (or a truncated read) will show the customer a confident-sounding but wrong diagnosis. The function needs a shape guard so invalid input produces a neutral "unrecognised" result instead of a fabricated area. (PLAN.md §11, §16.7)

## Read first
- `src/lib/rules/plain.ts` — the whole file, especially `plainForCode` (line ~62) and `areaFor` (line ~44).
- `src/lib/scan/types.ts` — confirm `MonitorName` import is the only external type.

## What to change
In `src/lib/rules/plain.ts`:

1. Add a small helper just above `plainForCode`:

```ts
const DTC_RE = /^[PBCU][0-9A-F]{3,4}$/;
```

2. At the top of `plainForCode`, after the `trim().toUpperCase()` line, add:

```ts
if (!DTC_RE.test(code)) {
  return { title: "unrecognised code", area: "the vehicle's diagnostic system" };
}
```

3. In `plainTitles`, after the existing `map`, filter out the "unrecognised code" title so it never appears in customer-facing joined strings:

```ts
export function plainTitles(codes: string[]): string {
  const titles = codes
    .map((c) => plainForCode(c).title)
    .filter((t) => t !== "unrecognised code");
  return [...new Set(titles)].join("; ");
}
```

4. Create `tests/unit/rules/plain.test.ts` with at least these cases:

```ts
import { describe, it, expect } from "vitest";
import { plainForCode, plainTitles } from "../../../src/lib/rules/plain";

describe("plainForCode", () => {
  it("returns a neutral result for an empty string", () => {
    const r = plainForCode("");
    expect(r.title).toBe("unrecognised code");
    expect(r.area).toBe("the vehicle's diagnostic system");
  });

  it("returns a neutral result for a non-DTC string", () => {
    const r = plainForCode("NOT-A-CODE");
    expect(r.title).toBe("unrecognised code");
  });

  it("still resolves known codes correctly", () => {
    expect(plainForCode("P0420").title).toBe("catalytic converter efficiency below normal");
    expect(plainForCode("p0301").title).toBe("misfire in cylinder 1");
  });
});

describe("plainTitles", () => {
  it("omits unrecognised entries from the joined string", () => {
    expect(plainTitles(["P0420", "", "P0300"])).toBe(
      "catalytic converter efficiency below normal; misfires in more than one cylinder"
    );
  });

  it("returns an empty string when all codes are unrecognised", () => {
    expect(plainTitles(["", "XYZ"])).toBe("");
  });
});
```

## Done when
`npm run check` passes (typecheck + lint + all Vitest tests green), including the new `tests/unit/rules/plain.test.ts`. The four `it` blocks above all pass, and no existing test is modified or removed.

## Claimed
By `desktop` at 2026-11-29 01:06.
