# Decode fuel trim, mass air flow and throttle (PIDs 06, 07, 10, 11)
Size: S

## Why
PLAN.md §8.6, and the team's idea 2 (the test-drive recorder). `src/lib/drive/recorder.ts` asks for PIDs 06, 07, 10
and 11, but it drops every PID that has no entry in `PID_DECODERS`, and `src/lib/obd/pids.ts` has none for these four.
So a real drive never records fuel trim, air flow or throttle, and the fuel-trim drive rule can never fire.
This replaces failed task 2000-040: that run was right, but an old assertion in `recorder.test.ts` said the hero
car doesn't report PID 10. It does (its `supportedPids` lists `"10"`), so that assertion is fixed here too.

## Read first
- `src/lib/obd/pids.ts`: only the `PID_DECODERS` table and the two helpers above it (`word`, `percent`).
- `tests/unit/drive/recorder.test.ts`: only the line quoted below.

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- **Do not list, search or explore directories**: Cline stops a run that repeats the same command. Open only the
  files this task names.
- Make the change first, then run `npm run check` once and fix what it reports.

## What to change
1. In `src/lib/obd/pids.ts`, add four entries to `PID_DECODERS`, keeping the table in PID order:

```ts
  0x06: { bytes: 1, decode: (d) => ((d[0] - 128) * 100) / 128 }, // short-term fuel trim bank 1, %
  0x07: { bytes: 1, decode: (d) => ((d[0] - 128) * 100) / 128 }, // long-term fuel trim bank 1, %
  0x10: { bytes: 2, decode: (d) => word(d) / 100 }, // mass air flow, g/s
  0x11: { bytes: 1, decode: percent }, // throttle position, %
```

2. In `tests/unit/drive/recorder.test.ts`, replace exactly this line:

```ts
    expect(sent).not.toContain("0110"); // the hero car doesn't report mass air flow
```

with:

```ts
    expect(sent).toContain("0110"); // the hero car reports mass air flow (PID 10)
```

Change nothing else in either file.

## Fixed file `tests/unit/obd/drivePids.test.ts`
```ts
// Test-drive PIDs (PLAN.md §8.6): fuel trims, mass air flow and throttle, so the drive recorder keeps them.
import { describe, it, expect } from "vitest";
import { decodePid, PID_DECODERS } from "@/lib/obd/pids";
import { recordDrive } from "@/lib/drive/recorder";
import { MockTransport } from "@/lib/obd/transports/mock";
import { getScenario } from "@/lib/sim/scenarios";
import type { Scenario } from "@/lib/sim/scenario";

describe("test-drive PID decoders", () => {
  it("decodes short- and long-term fuel trim (06, 07) as (A - 128) * 100 / 128", () => {
    for (const pid of [0x06, 0x07]) {
      expect(decodePid(pid, [0x80])).toBe(0);
      expect(decodePid(pid, [0x00])).toBe(-100);
      expect(decodePid(pid, [0xff])).toBeCloseTo(99.21875, 6);
      expect(decodePid(pid, [0x8a])).toBeCloseTo(7.8125, 6);
    }
  });

  it("decodes mass air flow (10) as (256A + B) / 100 grams per second", () => {
    expect(decodePid(0x10, [0x01, 0xf4])).toBe(5);
    expect(decodePid(0x10, [0x00, 0x00])).toBe(0);
    expect(decodePid(0x10, [0xff, 0xff])).toBeCloseTo(655.35, 6);
  });

  it("decodes throttle position (11) as A * 100 / 255, rounded like the other percentages", () => {
    expect(decodePid(0x11, [0xff])).toBe(100);
    expect(decodePid(0x11, [0x00])).toBe(0);
    expect(decodePid(0x11, [0x33])).toBe(20);
  });

  it("declares how many bytes each needs", () => {
    expect([0x06, 0x07, 0x10, 0x11].map((pid) => PID_DECODERS[pid]?.bytes)).toEqual([1, 1, 2, 1]);
  });

  it("keeps the existing decoders", () => {
    expect(decodePid(0x0c, [0x0a, 0xa0])).toBe(680);
    expect(decodePid(0x42, [0x37, 0x0a])).toBeCloseTo(14.09, 6);
  });

  it("lets the drive recorder fill the fuel trim, air flow and throttle fields", async () => {
    const hero = getScenario("cleared-jetta")!;
    // The hero car with drive values set, as the scripted demo drives set them.
    const car: Scenario = {
      ...hero,
      ecus: hero.ecus.map((ecu, i) =>
        i === 0 ? { ...ecu, values: { ...ecu.values, stftPct: 1.6, ltftPct: 3.1, mafGs: 4.2, throttlePct: 15 } } : ecu,
      ),
    };
    const transport = new MockTransport(car, { latencyMs: [0, 1] });
    await transport.connect();
    transport.ecu.respond("ATE0");
    transport.ecu.respond("0100");
    const controller = new AbortController();
    const recording = await recordDrive({
      transport,
      supportedPids: Object.fromEntries(car.ecus.map((e) => [e.id, e.supportedPids])),
      signal: controller.signal,
      intervalMs: 0,
      onSample: () => controller.abort(),
    });
    const sample = recording.samples[0];
    // The mock car rounds each value to whole bytes, so trims come back in steps of 0.78125 %.
    expect(sample.stftPct).toBeCloseTo(1.5625, 6);
    expect(sample.ltftPct).toBeCloseTo(3.125, 6);
    expect(sample.mafGs).toBeCloseTo(4.2, 6);
    expect(sample.throttlePct).toBe(15);
  });
});
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it).
- The only files you change are `src/lib/obd/pids.ts` and the one line in `tests/unit/drive/recorder.test.ts`.

## Claimed
By `desktop` at 2026-11-29 00:00.

## Result
Merged from `task/2100-010_audit_decode-fuel-trim-maf-throttle-pids_000047` by `desktop`.
