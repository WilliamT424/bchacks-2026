# Parse extra BLE service UUIDs
Size: S

## Why
PLAN.md §8.11. Some Bluetooth OBD adapters use a service the app doesn't know. `OBD_BLE_EXTRA_SERVICES` lets a
person add its UUID without a code change. This task adds the parser for that setting.

## Read first
Only the fixed test file below. You don't need PLAN.md.

## What to change
Create `src/lib/obd/transports/bleUuids.ts` exporting one pure function:

```ts
export function parseServiceUuids(csv: string | undefined): Array<number | string>
```

Rules, applied to each comma-separated entry:
1. Trim spaces and lowercase it. Remove a leading `0x`.
2. Exactly 4 hex digits → a number (`parseInt(entry, 16)`), e.g. `"FFF0"` → `0xfff0`.
3. The 128-bit form `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx` (hex) → the lowercase string.
4. Ignore anything else, and ignore an entry already in the result. Keep the input order.

No imports are needed. No React, DOM or Node APIs.

## Fixed file `tests/unit/obd/bleUuids.test.ts`
```ts
// Extra BLE service UUIDs from OBD_BLE_EXTRA_SERVICES (PLAN.md §8.11).
import { describe, it, expect } from "vitest";
import { parseServiceUuids } from "../../../src/lib/obd/transports/bleUuids";

describe("parseServiceUuids", () => {
  it("returns an empty list for undefined or blank input", () => {
    expect(parseServiceUuids(undefined)).toEqual([]);
    expect(parseServiceUuids("")).toEqual([]);
    expect(parseServiceUuids(" , ")).toEqual([]);
  });

  it("parses 16-bit ids with or without 0x, in any case", () => {
    expect(parseServiceUuids("FFF0, 0xffe0,18f0")).toEqual([0xfff0, 0xffe0, 0x18f0]);
    expect(parseServiceUuids("0XFFF0")).toEqual([0xfff0]);
  });

  it("keeps 128-bit UUIDs as lowercase strings", () => {
    expect(parseServiceUuids("E7810A71-73AE-499D-8C15-FAA9AEF0C3F2")).toEqual([
      "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
    ]);
  });

  it("ignores invalid entries and keeps the first of any duplicates", () => {
    expect(parseServiceUuids("FFF, xyz1, FFF0, fff0, 12345, 0x, e7810a71-73ae-499d-8c15")).toEqual([0xfff0]);
  });

  it("keeps the input order across both kinds", () => {
    expect(parseServiceUuids("e7810a71-73ae-499d-8c15-faa9aef0c3f2,FFE0")).toEqual([
      "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
      0xffe0,
    ]);
  });
});
```

## Done when
- `npm run check` passes, including the fixed test file above (already written for you; don't edit it).
- The only new file you write is `src/lib/obd/transports/bleUuids.ts`.

## Claimed
By `laptop-b` at 2026-11-28 17:33.

## Result
Code is on `task/2000-020_orch_parse-extra-ble-service-uuids_173308`. Worker: `laptop-b`.

```

up to date in 2s

> trade-in-truth@0.1.0 check
> npm run typecheck && npm run lint && npm run test


> trade-in-truth@0.1.0 typecheck
> tsc --noEmit

tests/unit/obd/bleUuids.test.ts(3,35): error TS2307: Cannot find module '../../../src/lib/obd/transports/bleUuids' or its corresponding type declarations.
check failed: npm run check

```

End of the Cline output:

```
[31merror:[0m Unauthorized: Please make sure you're using the latest version of Cline and re-authenticate your Cline account. (Request ID: zoeCgjBaHOAEYovAVFkugdUOsvWmlGTA)
```
