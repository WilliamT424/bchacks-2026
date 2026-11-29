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

  it("accepts 8-digit zero-padded 16-bit UUIDs with or without 0x", () => {
    expect(parseServiceUuids("1800")).toEqual([0x1800]);
    expect(parseServiceUuids("0x1800")).toEqual([0x1800]);
    expect(parseServiceUuids("00001800")).toEqual([0x1800]);
    expect(parseServiceUuids("0x00001800")).toEqual([0x1800]);
    expect(parseServiceUuids("00001800,00001801")).toEqual([0x1800, 0x1801]);
    expect(parseServiceUuids("00000000")).toEqual([0]);
  });

  it("dedupes 4-digit and 8-digit forms of the same id", () => {
    expect(parseServiceUuids("1800,00001800")).toEqual([0x1800]);
  });

  it("ignores 8-digit hex that is not a zero-padded 16-bit id", () => {
    expect(parseServiceUuids("12345678")).toEqual([]);
  });

  it("still parses 128-bit UUIDs that begin with zero-padded octets", () => {
    expect(parseServiceUuids("00001800-0000-1000-8000-00805f9b34fb")).toEqual([
      "00001800-0000-1000-8000-00805f9b34fb",
    ]);
  });
});
