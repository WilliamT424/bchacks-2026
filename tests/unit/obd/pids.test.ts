// PID formulas and supported-PID discovery (PLAN.md §8.6, Appendix B.4, §20.3).
import { describe, it, expect } from "vitest";
import {
  decodePid,
  decodeSupportedPids,
  hasNextRange,
  obdStandardLabel,
  pidHex,
} from "../../../src/lib/obd/pids";
import { MalformedResponseError } from "../../../src/lib/obd/errors";

const hexList = (pids: number[]) => pids.map(pidHex).join(" ");

describe("decodeSupportedPids", () => {
  it("matches the Appendix B.4 expectations", () => {
    expect(hexList(decodeSupportedPids(0x00, [0xbe, 0x3f, 0xa8, 0x13]))).toBe(
      "01 03 04 05 06 07 0B 0C 0D 0E 0F 10 11 13 15 1C 1F 20",
    );
    expect(hexList(decodeSupportedPids(0x20, [0x80, 0x01, 0x80, 0x01]))).toBe("21 30 31 40");
    expect(hexList(decodeSupportedPids(0x40, [0x40, 0x0c, 0x00, 0x00]))).toBe("42 4D 4E");
  });

  it("handles all bits off and all bits on", () => {
    expect(decodeSupportedPids(0x00, [0, 0, 0, 0])).toEqual([]);
    const all = decodeSupportedPids(0xa0, [0xff, 0xff, 0xff, 0xff]);
    expect(all).toHaveLength(32);
    expect(all[0]).toBe(0xa1);
    expect(all[31]).toBe(0xc0);
  });

  it("reads the next-range bit", () => {
    expect(hasNextRange([0xbe, 0x3f, 0xa8, 0x13])).toBe(true);
    expect(hasNextRange([0x40, 0x0c, 0x00, 0x00])).toBe(false);
  });

  it("needs four bytes", () => {
    expect(() => decodeSupportedPids(0, [1, 2, 3])).toThrow(MalformedResponseError);
  });
});

describe("decodePid", () => {
  it.each([
    // pid, bytes, expected
    [0x04, [0x00], 0],
    [0x04, [0x6b], 42],
    [0x04, [0xff], 100],
    [0x05, [0x00], -40],
    [0x05, [0x7b], 83],
    [0x05, [0xff], 215],
    [0x0c, [0x00, 0x00], 0],
    [0x0c, [0x0a, 0xa0], 680],
    [0x0c, [0x1c, 0xe8], 1850],
    [0x0c, [0xff, 0xff], 16383.75],
    [0x0d, [0x00], 0],
    [0x0d, [0x38], 56],
    [0x0d, [0xff], 255],
    [0x1c, [0x01], 1],
    [0x1f, [0x00, 0x00], 0],
    [0x1f, [0x02, 0x58], 600],
    [0x1f, [0xff, 0xff], 65535],
    [0x21, [0x00, 0x00], 0],
    [0x21, [0x00, 0x8c], 140],
    [0x21, [0xff, 0xff], 65535],
    [0x2f, [0x00], 0],
    [0x2f, [0x80], 50],
    [0x2f, [0xff], 100],
    [0x30, [0x00], 0],
    [0x30, [0x02], 2],
    [0x30, [0xff], 255],
    [0x31, [0x00, 0x00], 0],
    [0x31, [0x00, 0x0f], 15],
    [0x31, [0xff, 0xff], 65535],
    [0x42, [0x00, 0x00], 0],
    [0x42, [0x37, 0x0a], 14.09],
    [0x42, [0xff, 0xff], 65.535],
    [0x4d, [0x00, 0x00], 0],
    [0x4d, [0xff, 0xff], 65535],
    [0x4e, [0x00, 0x19], 25],
    [0x4e, [0xff, 0xff], 65535],
    [0xa6, [0x00, 0x00, 0x00, 0x00], 0],
    [0xa6, [0x00, 0x0e, 0x3e, 0x2c], 93342],
    [0xa6, [0xff, 0xff, 0xff, 0xff], 429496729.5],
  ])("PID %s with %j decodes to %s", (pid, bytes, expected) => {
    expect(decodePid(pid, bytes)).toBeCloseTo(expected, 6);
  });

  it("throws for an unknown PID or too few bytes", () => {
    expect(() => decodePid(0x99, [0])).toThrow(MalformedResponseError);
    expect(() => decodePid(0x0c, [0x0a])).toThrow(MalformedResponseError);
  });
});

describe("obdStandardLabel", () => {
  it("labels known values and returns null otherwise", () => {
    expect(obdStandardLabel(1)).toBe("OBD-II (CARB)");
    expect(obdStandardLabel(13)).toBe("JOBD, EOBD and OBD-II");
    expect(obdStandardLabel(250)).toBeNull();
  });
});
