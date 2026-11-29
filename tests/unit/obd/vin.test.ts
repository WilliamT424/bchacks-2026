// VIN decoding and validation (PLAN.md §8.9, §9.2, §20.3).
import { describe, it, expect } from "vitest";
import {
  computeCheckDigit,
  decodeVinPayload,
  isCheckDigitValid,
  isValidVinFormat,
  normalizeVin,
} from "../../../src/lib/obd/vin";
import { parseResponse } from "../../../src/lib/obd/parse";
import { answerTo, loadTranscript } from "../../helpers/transcript";

const SCENARIO_VINS = ["3VWD17AJ9EM359623", "1FTFW1EFXCFA27431", "4T1BF1FK8FU918274", "2HGFC2F55HH512345"];

describe("check digit", () => {
  it.each(SCENARIO_VINS)("%s is valid", (vin) => {
    expect(isValidVinFormat(vin)).toBe(true);
    expect(isCheckDigitValid(vin)).toBe(true);
    expect(computeCheckDigit(vin)).toBe(vin[8]);
  });

  it("flags a mutated VIN without rejecting its format", () => {
    const mutated = "3VWD17AJ9EM359624";
    expect(isValidVinFormat(mutated)).toBe(true);
    expect(isCheckDigitValid(mutated)).toBe(false);
  });

  it("computes X for a remainder of 10", () => {
    expect(computeCheckDigit("1FTFW1EFXCFA27431")).toBe("X");
  });
});

describe("format", () => {
  it("rejects I, O, Q, wrong lengths and symbols", () => {
    expect(isValidVinFormat("3VWD17AJ9EM35962I")).toBe(false);
    expect(isValidVinFormat("3VWD17AJ9EM35962O")).toBe(false);
    expect(isValidVinFormat("3VWD17AJ9EM35962Q")).toBe(false);
    expect(isValidVinFormat("3VWD17AJ9EM35962")).toBe(false);
    expect(isValidVinFormat("3VWD17AJ9EM3596233")).toBe(false);
    expect(isValidVinFormat("3VWD17AJ9EM35962*")).toBe(false);
    expect(isCheckDigitValid("3VWD17AJ9EM35962I")).toBe(false);
  });

  it("normalizes typed input", () => {
    expect(normalizeVin(" 3vwd17aj9-em359623 ")).toBe("3VWD17AJ9EM359623");
  });
});

describe("decodeVinPayload", () => {
  it.each([
    ["cleared-jetta.txt", "3VWD17AJ9EM359623"],
    ["misfire-f150.txt", "1FTFW1EFXCFA27431"],
    ["lean-camry-clean-civic.txt", "2HGFC2F55HH512345"],
  ])("reads the VIN in %s", (file, vin) => {
    const payload = parseResponse(answerTo(loadTranscript(file), "0902"), "0902").get("7E8")!;
    expect(decodeVinPayload(payload)).toBe(vin);
  });

  it("reads the Camry frames from B.3", () => {
    const raw = "7E8 10 14 49 02 01 34 54 31\n7E8 21 42 46 31 46 4B 38 46\n7E8 22 55 39 31 38 32 37 34";
    expect(decodeVinPayload(parseResponse(raw, "0902").get("7E8")!)).toBe("4T1BF1FK8FU918274");
  });

  it("tolerates zero padding and a missing item count", () => {
    const vin = Array.from("3VWD17AJ9EM359623", (c) => c.charCodeAt(0));
    expect(decodeVinPayload([0x49, 0x02, 0x01, 0x00, 0x00, 0x00, ...vin])).toBe("3VWD17AJ9EM359623");
    expect(decodeVinPayload([0x49, 0x02, ...vin])).toBe("3VWD17AJ9EM359623");
  });

  it("returns null for a short or foreign payload", () => {
    expect(decodeVinPayload([0x49, 0x02, 0x01, 0x33])).toBeNull();
    expect(decodeVinPayload([0x41, 0x02, 0x01])).toBeNull();
  });
});
