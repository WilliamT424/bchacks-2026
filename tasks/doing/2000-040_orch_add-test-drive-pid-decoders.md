# Add the PID decoders the test-drive recorder needs
Size: S

## Why
The test-drive recorder (team idea 2) reads fuel trims, manifold pressure, timing, airflow and throttle while driving.
`src/lib/obd/pids.ts` doesn't decode those yet.

## Read first
- `src/lib/obd/pids.ts`: the `PID_DECODERS` table and the `word` and `percent` helpers in it.
- The fixed test file below. You don't need PLAN.md.

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- Write the file first, then run `npm run check` once and fix what it reports.

## What to change
In `src/lib/obd/pids.ts`, add six entries to `PID_DECODERS`, keeping the table in PID order (after `0x05`, before `0x0c`
for the first four; `0x10` and `0x11` after `0x0d`). `A` is `d[0]`, `B` is `d[1]`:

| PID | bytes | decode | meaning |
|---|---|---|---|
| `0x06` | 1 | `((d[0] - 128) * 100) / 128` | short-term fuel trim bank 1, % |
| `0x07` | 1 | `((d[0] - 128) * 100) / 128` | long-term fuel trim bank 1, % |
| `0x0b` | 1 | `d[0]` | intake manifold pressure, kPa |
| `0x0e` | 1 | `d[0] / 2 - 64` | timing advance, degrees |
| `0x10` | 2 | `word(d) / 100` | mass air flow, g/s |
| `0x11` | 1 | `percent` | throttle position, % |

Add a short comment on each line, like the existing ones. Change nothing else in the file.

## Fixed file `tests/unit/obd/pidsDrive.test.ts`
```ts
// PIDs the test-drive recorder reads (PLAN.md §8.6 style; team update, idea 2).
import { describe, it, expect } from "vitest";
import { decodePid, PID_DECODERS } from "@/lib/obd/pids";

describe("test-drive PIDs", () => {
  it.each([
    // Short-term fuel trim bank 1: (A − 128) × 100 / 128, %
    [0x06, [0x00], -100],
    [0x06, [0x80], 0],
    [0x06, [0x8a], 7.8125],
    [0x06, [0xff], 99.21875],
    // Long-term fuel trim bank 1: same formula
    [0x07, [0x00], -100],
    [0x07, [0x76], -7.8125],
    [0x07, [0xff], 99.21875],
    // Intake manifold absolute pressure: A, kPa
    [0x0b, [0x00], 0],
    [0x0b, [0x21], 33],
    [0x0b, [0xff], 255],
    // Timing advance: A / 2 − 64, degrees before TDC
    [0x0e, [0x00], -64],
    [0x0e, [0x94], 10],
    [0x0e, [0xff], 63.5],
    // Mass air flow: (256A + B) / 100, g/s
    [0x10, [0x00, 0x00], 0],
    [0x10, [0x01, 0x2c], 3],
    [0x10, [0xff, 0xff], 655.35],
    // Throttle position: A × 100 / 255, rounded to a whole %
    [0x11, [0x00], 0],
    [0x11, [0x26], 15],
    [0x11, [0xff], 100],
  ])("PID %s with %j decodes to %s", (pid, bytes, expected) => {
    expect(decodePid(pid, bytes)).toBeCloseTo(expected, 6);
  });

  it("declares how many bytes each needs", () => {
    expect([0x06, 0x07, 0x0b, 0x0e, 0x10, 0x11].map((pid) => PID_DECODERS[pid]?.bytes)).toEqual([1, 1, 1, 1, 2, 1]);
  });

  it("keeps the existing decoders", () => {
    expect(decodePid(0x0c, [0x0a, 0xa0])).toBe(680);
    expect(decodePid(0x42, [0x37, 0x0a])).toBeCloseTo(14.09, 6);
  });
});
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it) and the existing
  `tests/unit/obd/pids.test.ts`.
- The only file you change is `src/lib/obd/pids.ts`.

## Claimed
By `DESKTOP-2GPTU6O` at 2026-11-28 22:45.
