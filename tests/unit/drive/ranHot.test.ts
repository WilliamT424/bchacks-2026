// Drive rule: engine ran hot — coolant held above 120 °C for an extended period (team update, idea 2).
import { describe, it, expect } from "vitest";
import { detectRanHot } from "@/lib/drive/rules/ranHot";
import type { DriveSample } from "@/lib/drive/types";

/** One sample per 5 s for `count` samples. */
const series = (count: number, f: (i: number) => Partial<DriveSample>): DriveSample[] =>
  Array.from({ length: count }, (_, i) => ({ t: i * 5_000, ...f(i) }));

/** One sample per 5 s from an explicit list of coolant temperatures; `undefined` = the car didn't report it. */
const temps = (values: Array<number | undefined>): DriveSample[] =>
  values.map((coolantC, i) => ({ t: i * 5_000, coolantC }));

describe("detectRanHot", () => {
  it("flags coolant that holds above 120 °C for five or more consecutive samples", () => {
    expect(detectRanHot(series(7, () => ({ coolantC: 122 })))).toEqual({
      id: "DRIVE-RAN-HOT",
      severity: "medium",
      title: "Engine ran hot",
      detail: "Coolant temperature stayed above 120 °C for an extended period.",
      likelyCause: "Often a low coolant level, a failing coolant fan or a thermostat stuck closed.",
      evidence: [
        { label: "Consecutive hot readings", value: "7 samples" },
        { label: "Peak coolant temperature", value: "122 °C" },
      ],
    });
  });

  it("does not fire when fewer than five consecutive samples are hot", () => {
    expect(detectRanHot(series(4, () => ({ coolantC: 125 })))).toBeNull();
  });

  it("does not fire when the coolant never reaches 120 °C", () => {
    expect(detectRanHot(series(6, () => ({ coolantC: 119 })))).toBeNull();
  });

  it("resets the run when a cooler reading breaks it", () => {
    expect(detectRanHot(temps([121, 121, 121, 90, 121, 121, 121]))).toBeNull();
  });

  it("resets the run when a sample has no coolant reading", () => {
    expect(detectRanHot(temps([122, 122, undefined, 122, 122, 122]))).toBeNull();
  });
});