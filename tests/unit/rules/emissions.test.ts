// Protects the emissions-test readiness verdict (issue #120): the check-engine light fails, the model-year limits
// (2 unfinished for 1996–2000, 1 for 2001+), continuous self-tests don't count, and neutral wording.
import { describe, expect, it } from "vitest";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { EMISSIONS_NOTE, emissionsReadiness } from "@/lib/rules/emissions";
import type { ScanResult } from "@/lib/scan/types";
import { heroScan } from "../../helpers/fixtures";

type Monitors = ScanResult["monitors"];
const done = { state: "complete", continuous: false } as const;
const open = { state: "incomplete", continuous: false } as const;
const scan = (monitors: Monitors, milOn = false) => ({ monitors, mil: { on: milOn, dtcCount: 0 } });

describe("emissions readiness", () => {
  it("is ready when the light is off and every counted self-test is finished", () => {
    const r = emissionsReadiness(scan({ catalyst: done, evap: done, o2Sensor: done }), 2014);
    expect(r).toMatchObject({ verdict: "ready", unfinished: 0, checked: 3, allowed: 1, yearAssumed: false });
    expect(r.detail).toMatch(/all 3 self-tests/);
  });

  it("allows one unfinished self-test for 2001 and newer, and fails the second", () => {
    expect(emissionsReadiness(scan({ catalyst: done, evap: open }), 2001).verdict).toBe("ready");
    const r = emissionsReadiness(scan({ catalyst: open, evap: open }), 2001);
    expect(r).toMatchObject({ verdict: "not_ready", unfinished: 2, allowed: 1 });
    expect(r.detail).toMatch(/2 self-tests haven't finished\. Up to 1 may be unfinished for a 2001 car/);
  });

  it("allows two unfinished self-tests for 1996 to 2000", () => {
    expect(emissionsReadiness(scan({ catalyst: open, evap: open, o2Sensor: done }), 2000)).toMatchObject({ verdict: "ready", allowed: 2 });
    expect(emissionsReadiness(scan({ catalyst: open, evap: open, o2Sensor: open }), 1998).verdict).toBe("not_ready");
  });

  it("uses the stricter limit and says so when the model year is unknown", () => {
    const r = emissionsReadiness(scan({ catalyst: open, evap: open }), null);
    expect(r).toMatchObject({ verdict: "not_ready", allowed: 1, yearAssumed: true });
    expect(r.detail).toMatch(/model year isn't known/);
  });

  it("does not count continuous or unsupported self-tests", () => {
    const r = emissionsReadiness(
      scan({
        misfire: { state: "incomplete", continuous: true },
        fuelSystem: { state: "incomplete", continuous: true },
        catalyst: done,
        egrVvt: { state: "unsupported", continuous: false },
      }),
      2014,
    );
    expect(r).toMatchObject({ verdict: "ready", unfinished: 0, checked: 1 });
  });

  it("fails while the check-engine light is on, even with every self-test finished", () => {
    expect(emissionsReadiness(scan({ catalyst: done }, true), 2014).verdict).toBe("fail");
  });

  it("is unknown when the car reports no counted self-tests", () => {
    expect(emissionsReadiness(scan({}), 2014).verdict).toBe("unknown");
    expect(emissionsReadiness(scan({ misfire: { state: "complete", continuous: true } }), 2014).verdict).toBe("unknown");
  });

  it("says the demo Jetta with recently cleared codes isn't ready yet", () => {
    expect(emissionsReadiness(heroScan, 2014).verdict).toBe("not_ready");
  });

  it("uses neutral wording everywhere", () => {
    const cases = [
      emissionsReadiness(scan({ catalyst: done }), 2014),
      emissionsReadiness(scan({ catalyst: open, evap: open }), null),
      emissionsReadiness(scan({ catalyst: done }, true), 2014),
      emissionsReadiness(scan({}), 2014),
    ];
    const text = [EMISSIONS_NOTE, ...cases.flatMap((c) => [c.title, c.detail])].join(" ");
    expect(text).not.toMatch(new RegExp(`\\b(${BANNED_WORDS.join("|")})\\b`, "i"));
  });
});
