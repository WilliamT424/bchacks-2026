import { describe, expect, it } from "vitest";
import type { SignedReportPayload } from "@/lib/report/payload";
import { NOT_AVAILABLE, NOT_REPORTED, reportIdFrom, sideBySide } from "@/lib/report/sideBySide";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { signedPayload } from "../../helpers/signedPayload";

const value = (result: ReturnType<typeof sideBySide>, label: string) => {
  const row = result.sections.flatMap((s) => s.rows).find((r) => r.label === label);
  if (!row) throw new Error(`no row ${label}`);
  return [row.a, row.b];
};

const a = signedPayload();
const b: SignedReportPayload = signedPayload({
  reportId: "bbbbbbbbbbbbbbbbbbbbbb",
  scannedAt: "2026-11-23T12:00:00.000Z",
  vinFromEcu: null,
  vehicle: null,
  odometer: { userKm: 90000, pidKm: null },
  dtcs: { stored: [], pending: [], permanent: [] },
  monitors: { evap: "incomplete" },
  scanComplete: false,
});

describe("sideBySide", () => {
  it("lists different cars and marks what a report lacks", () => {
    const result = sideBySide(a, b);
    expect(value(result, "VIN read from the car")).toEqual(["3VWD17AJ9EM359623", NOT_REPORTED]);
    expect(value(result, "Year, make, model")[1]).toBe(NOT_REPORTED);
    expect(value(result, "Permanent")).toEqual(["P0420", "None reported (scan incomplete)"]);
    expect(value(result, "Catalytic converter")).toEqual(["Not finished", NOT_REPORTED]);
    expect(value(result, "Fuel vapor (EVAP) system")).toEqual([NOT_REPORTED, "Not finished"]);
  });

  it("says when the scans were taken at different times", () => {
    expect(sideBySide(a, b).notices.join(" ")).toContain("5 days apart");
    expect(sideBySide(a, signedPayload({ reportId: "cccccccccccccccccccccc" })).notices).toEqual([
      "Both reports have the same VIN: they are two scans of one car.",
    ]);
  });

  it("takes no values from a report that did not pass", () => {
    const result = sideBySide(a, null);
    expect(result.sections.flatMap((s) => s.rows).every((r) => r.b === NOT_AVAILABLE)).toBe(true);
    expect(result.notices).toEqual([]);
    expect(sideBySide(null, null).sections).toEqual([]);
  });

  it("never ranks the cars or accuses anyone", () => {
    const text = JSON.stringify(sideBySide(a, b));
    expect(text).not.toMatch(/\b(better|worse|winner|recommend\w*|should buy)\b/i);
    expect(text).not.toMatch(new RegExp(`\\b(${BANNED_WORDS.join("|")})\\b`, "i"));
  });
});

describe("reportIdFrom", () => {
  const id = "kCBj27dE77FQlv8Vy17e5A";

  it("reads a pasted verify link or a bare id", () => {
    for (const input of [id, ` https://example.com/verify/${id} `, `http://localhost:3000/verify/${id}?before=x`, `/verify/${id}/`]) {
      expect(reportIdFrom(input)).toBe(id);
    }
  });

  it("refuses anything else", () => {
    for (const input of ["", "compare", "https://example.com/r/" + id, `https://example.com/verify/${id}/sticker`, "not a link at all"]) {
      expect(reportIdFrom(input)).toBeNull();
    }
  });
});
