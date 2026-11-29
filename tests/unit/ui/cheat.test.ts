import { describe, expect, it } from "vitest";
import { editedPayload, originalEdits, reportCodes } from "@/app/verify/cheat";
import type { SignedReportPayload } from "@/lib/report/payload";

// Only the fields the edits touch.
const payload = {
  odometer: { userKm: 180890, pidKm: null },
  dtcs: { stored: ["P0171"], pending: ["P0420"], permanent: ["P0420"] },
} as SignedReportPayload;

describe("cheat edits", () => {
  it("leaves the payload as signed until something is changed", () => {
    expect(editedPayload(payload, originalEdits(payload))).toEqual(payload);
  });

  it("changes the odometer and erases a code from every list, without touching the original", () => {
    const edited = editedPayload(payload, { odometer: "90000", removedCodes: ["P0420"] });
    expect(edited.odometer.userKm).toBe(90000);
    expect(edited.dtcs).toEqual({ stored: ["P0171"], pending: [], permanent: [] });
    expect(payload.dtcs.permanent).toEqual(["P0420"]);
  });

  it("lists each code once", () => {
    expect(reportCodes(payload)).toEqual(["P0171", "P0420"]);
  });
});
