// Protects the door-jamb VIN check (issue #42): barcode normalization, match, mismatch in neutral words,
// and no ECU VIN.
import { describe, expect, it } from "vitest";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { checkBodyVin, isValidBodyVin, normalizeBodyVin } from "@/lib/report/bodyVin";

const VIN = "3VWD17AJ9EM359623";

describe("normalizeBodyVin", () => {
  it("strips spaces, dashes and the import 'I' prefix door barcodes carry", () => {
    expect(normalizeBodyVin(" 3vwd17aj9-em359623 ")).toBe(VIN);
    expect(normalizeBodyVin(`I${VIN}`)).toBe(VIN);
    expect(isValidBodyVin(`I${VIN}`)).toBe(true);
    expect(isValidBodyVin("3VWD17AJ9EM35962")).toBe(false);
    expect(isValidBodyVin("3VWD17AJ9EM35962O")).toBe(false);
  });
});

describe("checkBodyVin", () => {
  it("matches, mismatches neutrally, or can't compare", () => {
    expect(checkBodyVin(VIN, VIN).status).toBe("match");
    const off = checkBodyVin("1HGCM82633A004352", VIN);
    expect(off.status).toBe("mismatch");
    expect(off.message).toMatch(/replaced engine computer/);
    expect(off.message).not.toMatch(new RegExp(`\\b(${BANNED_WORDS.join("|")})\\b`, "i"));
    expect(checkBodyVin(VIN, null)).toMatchObject({ status: "no_ecu_vin", ecuVin: null });
  });
});
