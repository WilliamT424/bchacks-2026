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
