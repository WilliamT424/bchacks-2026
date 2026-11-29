// Trouble-code decoding (PLAN.md §8.7, §20.3).
import { describe, it, expect } from "vitest";
import { decodeDtcBytes, decodeDtcPayload, dtcSystem, isGenericDtc, toDtc } from "../../../src/lib/obd/dtc";
import { MalformedResponseError } from "../../../src/lib/obd/errors";
import { parseResponse } from "../../../src/lib/obd/parse";

describe("decodeDtcBytes", () => {
  it.each([
    [0x04, 0x20, "P0420"],
    [0x03, 0x01, "P0301"],
    [0x01, 0x71, "P0171"],
    [0x04, 0x42, "P0442"],
    [0xc1, 0x00, "U0100"],
    [0x41, 0x23, "C0123"],
    [0x81, 0x23, "B0123"],
    [0x11, 0x23, "P1123"],
    [0x2a, 0xbc, "P2ABC"],
    [0xff, 0xff, "U3FFF"],
  ])("%s %s → %s", (high, low, code) => {
    expect(decodeDtcBytes(high, low)).toBe(code);
  });

  it("returns null for 00 00", () => {
    expect(decodeDtcBytes(0, 0)).toBeNull();
  });
});

describe("decodeDtcPayload", () => {
  it("reads the count byte and the pairs", () => {
    expect(decodeDtcPayload([0x43, 0x02, 0x03, 0x01, 0x03, 0x00])).toEqual(["P0301", "P0300"]);
    expect(decodeDtcPayload([0x4a, 0x01, 0x04, 0x20])).toEqual(["P0420"]);
    expect(decodeDtcPayload([0x43, 0x00])).toEqual([]);
  });

  it("decodes the three-code multi-frame answer with padding (B.4)", () => {
    const payload = parseResponse("7E8 10 08 43 03 03 01 03 00\n7E8 21 01 71 00 00 00 00 00", "03").get("7E8")!;
    expect(decodeDtcPayload(payload)).toEqual(["P0301", "P0300", "P0171"]);
  });

  it("skips 00 00 pairs, removes repeats and reads no further than the count", () => {
    expect(decodeDtcPayload([0x43, 0x03, 0x00, 0x00, 0x04, 0x20, 0x04, 0x20])).toEqual(["P0420"]);
    expect(decodeDtcPayload([0x43, 0x01, 0x04, 0x20, 0x03, 0x01])).toEqual(["P0420"]);
  });

  it("stops at the end of the data when the count is too high", () => {
    expect(decodeDtcPayload([0x43, 0x05, 0x04, 0x20])).toEqual(["P0420"]);
  });

  it("needs a count byte", () => {
    expect(() => decodeDtcPayload([0x43])).toThrow(MalformedResponseError);
  });
});

describe("generic or manufacturer-specific", () => {
  it.each([
    ["P0420", true],
    ["C0123", true],
    ["B0001", true],
    ["U0100", true],
    ["P2096", true],
    ["P3400", true],
    ["P3999", true],
    ["B3000", true],
    ["C3000", true],
    ["U3000", true],
    ["P1128", false],
    ["P3000", false],
    ["P3399", false],
    ["B1000", false],
    ["B2000", false],
    ["C1234", false],
    ["U1000", false],
    ["U2000", false],
  ])("%s generic: %s", (code, generic) => {
    expect(isGenericDtc(code)).toBe(generic);
  });
});

describe("toDtc", () => {
  it("tags the code with kind, ECU and system", () => {
    expect(toDtc("P0420", "permanent", "7E8")).toEqual({
      code: "P0420",
      kind: "permanent",
      ecu: "7E8",
      system: "powertrain",
      generic: true,
    });
    expect(dtcSystem("U0100")).toBe("network");
    expect(dtcSystem("B1234")).toBe("body");
    expect(dtcSystem("C0035")).toBe("chassis");
  });
});
