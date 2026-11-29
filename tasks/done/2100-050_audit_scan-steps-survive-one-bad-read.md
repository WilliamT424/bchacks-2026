# Scan steps keep their other readings when one read fails
Size: M

## Why
PLAN.md §10 and §11. The cleared-codes reveal depends on the `history` step of `src/lib/scan/orchestrator.ts`
(distance since reset, PID 31; warm-ups, PID 30; minutes, PID 4E). Today the step assigns `result.sinceCleared` only
after all three reads return, so one timeout or garbled answer on PID 4E throws away the 15 km and 2 warm-ups already
read, and RF-CLEARED-RECENT never fires. The `mil` step has the same shape: one module's short `0101` answer makes
`decodeMonitorStatus` throw before the trouble codes (modes 03, 07, 0A) are read, and one bad mode loses the others.

## Read first
- `src/lib/scan/orchestrator.ts`: the `StopScan` class, the `query` and `readPid` helpers, the `"mil"` and
  `"history"` steps, the step loop near the end of `runScan` (how a thrown error becomes `result.errors`), and
  `sendOrEmpty` at the bottom.

## How to work
- Write files with your file-writing tool. Never write files with shell commands such as `echo`, `Out-File` or `>`.
- Never stop or kill processes. Open only the files this task names; don't list or search directories.
- Make the change, then run `npm run check` and fix what it reports.

## What to change
All in `src/lib/scan/orchestrator.ts`.

1. Add a module-level helper next to `sendOrEmpty`:

```ts
/**
 * Run one read inside a step. A failure other than `StopScan` is pushed to `errors` and gives null, so the step
 * keeps its other readings; the step rethrows `errors[0]` once it has saved them.
 */
async function attempt<T>(read: () => Promise<T>, errors: unknown[]): Promise<T | null>
```

   It returns `await read()`, rethrows a `StopScan` unchanged (a dropped link or the 90 s ceiling must still stop the
   scan), and otherwise pushes the error and returns `null`.

2. `history` step: create `const errors: unknown[] = []` and wrap each of the five `readPid` calls (31, 30, 4E, 21, 4D)
   in `attempt(...)`. Assign `result.sinceCleared` and `result.withMil` exactly as now (a failed read is `null`), then
   `if (errors.length) throw errors[0];` so the step is still recorded as failed, with its readings kept.

3. `mil` step: create `const errors: unknown[] = []`.
   - Wrap `query("0101")` in `attempt`.
   - Decode each module's `0101` payload in its own `try/catch`. Skip a module whose payload doesn't decode. Only if
     *no* module decoded, push the first decode error to `errors`.
   - Pick the primary module with `primaryEcu(...)` over the modules that decoded (not all that answered), and set
     `result.monitors`, `result.ignition` from it as now. Set `result.mil` only when at least one module decoded.
   - Wrap each of the three trouble-code `query(...)` calls in `attempt`, so one bad mode doesn't stop the others.
   - After the codes, `if (errors.length) throw errors[0];` (before the `return` of the step's detail text).

4. Change nothing else: not the other steps, the events, `ScanResult` or the error codes.

A reference shape (not the only correct one) for step 2:

```ts
const errors: unknown[] = [];
const distance = await attempt(() => readPid(0x31), errors);
const warmups = await attempt(() => readPid(0x30), errors);
result.sinceCleared = { distanceKm: distance, warmups, minutes: await attempt(() => readPid(0x4e), errors), saturated: { … as now … } };
result.withMil = { distanceKm: await attempt(() => readPid(0x21), errors), minutes: await attempt(() => readPid(0x4d), errors) };
if (errors.length) throw errors[0];
```

## Fixed file `tests/unit/scan/oneBadAnswer.test.ts`
```ts
// Scan orchestrator (PLAN.md §10): one bad answer must not throw away the readings around it.
// The reset history (PID 31, 30, 4E) is the cleared-codes reveal, so a timeout on one PID must not lose the others.
import { describe, it, expect } from "vitest";
import { runScan } from "@/lib/scan/orchestrator";
import { MockTransport } from "@/lib/obd/transports/mock";
import { getScenario } from "@/lib/sim/scenarios";

const hero = getScenario("cleared-jetta")!;

/** The hero car, with `patch` able to replace the adapter's answer (a list of lines) to any command. */
function heroScan(patch: (command: string, real: string[] | null) => string[] | null) {
  const transport = new MockTransport(hero, { latencyMs: [0, 1], fragment: false });
  const respond = transport.ecu.respond.bind(transport.ecu);
  transport.ecu.respond = (command: string) => patch(command.replace(/\s+/g, "").toUpperCase(), respond(command));
  return runScan({ transport, userOdometerKm: hero.vehicle.userOdometerKm, commandTimeoutMs: 200 });
}

const steps = (errors: Array<{ step: string }>) => errors.map((e) => e.step);

describe("a bad answer inside a scan step", () => {
  it("keeps distance and warm-ups since reset when the minutes PID (4E) answers garbage", async () => {
    const result = await heroScan((c, real) => (c === "014E" ? ["7E8 03 41 4E"] : real));
    expect(result.sinceCleared).toEqual({
      distanceKm: 15,
      warmups: 2,
      minutes: null,
      saturated: { distance: false, warmups: false },
    });
    expect(result.withMil).toEqual({ distanceKm: 0, minutes: 0 });
    expect(steps(result.errors)).toEqual(["history"]);
  });

  it("keeps the reset history when the minutes PID never answers", async () => {
    const result = await heroScan((c, real) => (c === "014E" ? null : real));
    expect(result.sinceCleared).toMatchObject({ distanceKm: 15, warmups: 2, minutes: null });
    expect(steps(result.errors)).toEqual(["history"]);
  });

  it("keeps the reset history when the distance-with-light-on PID (21) answers garbage", async () => {
    const result = await heroScan((c, real) => (c === "0121" ? ["7E8 04 41 21 00"] : real));
    expect(result.sinceCleared).toEqual({
      distanceKm: 15,
      warmups: 2,
      minutes: 25,
      saturated: { distance: false, warmups: false },
    });
    expect(result.withMil).toEqual({ distanceKm: null, minutes: 0 });
    expect(steps(result.errors)).toEqual(["history"]);
  });

  it("reads monitors and codes when a second module sends a short monitor-status answer", async () => {
    const clean = await heroScan((_, real) => real);
    const result = await heroScan((c, real) => (c === "0101" && real ? [...real, "7E9 04 41 01 00 00"] : real));
    expect(result.monitors).toEqual(clean.monitors);
    expect(result.mil).toEqual({ on: false, dtcCount: 0 });
    expect(result.dtcs).toEqual([{ code: "P0420", kind: "permanent", ecu: "7E8", system: "powertrain", generic: true }]);
    expect(result.errors).toEqual([]);
  });

  it("still reads pending and permanent codes when the stored-codes answer (03) is garbage", async () => {
    const result = await heroScan((c, real) => (c === "03" ? ["7E8 10 0A 43 04 01 01 02 02"] : real));
    expect(result.dtcs).toEqual([{ code: "P0420", kind: "permanent", ecu: "7E8", system: "powertrain", generic: true }]);
    expect(result.monitors).toMatchObject({ catalyst: { state: "incomplete" } });
    expect(steps(result.errors)).toEqual(["mil"]);
  });

  it("changes nothing for a clean scan", async () => {
    const result = await heroScan((_, real) => real);
    expect(result.errors).toEqual([]);
    expect(result.sinceCleared).toEqual({ distanceKm: 15, warmups: 2, minutes: 25, saturated: { distance: false, warmups: false } });
  });
});
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it) and the existing
  `tests/unit/scan/orchestrator.test.ts` and `tests/integration/live-scan-path.test.ts` (the hero car must still
  give exactly the backend's red flags).
- The only file you change is `src/lib/scan/orchestrator.ts`.

## Claimed
By `desktop` at 2026-11-29 00:07.

## Result
Merged from `task/2100-050_audit_scan-steps-survive-one-bad-read_000751` by `desktop`.
