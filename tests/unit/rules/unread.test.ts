// A finished scan that couldn't read its trouble codes must never read as a clean car (issue #155).
import { describe, expect, it } from "vitest";
import { linkCard } from "@/lib/report/card";
import { compareWithReport } from "@/lib/report/compare";
import { listingSummary } from "@/lib/report/listing";
import { buildSignedPayload } from "@/lib/report/payload";
import { repairProof } from "@/lib/report/repairProof";
import { confidenceForScan, tradeInConfidence } from "@/lib/rules/confidence";
import { COPY } from "@/lib/rules/copy";
import { evaluate, scanHeadline } from "@/lib/rules/redflags";
import { sellerQuestions } from "@/lib/rules/sellerQuestions";
import { codesUnread } from "@/lib/rules/unread";
import type { ScanResult } from "@/lib/scan/types";
import { heroScan, makeAppraisal } from "../../helpers/fixtures";

const error = { step: "mil", code: "timeout", message: "The car didn't answer in time." };

// The hero scan made clean: no codes, every self-test done, no reset.
function scanWith(errors: ScanResult["errors"]): ScanResult {
  return {
    ...heroScan,
    mil: { on: false, dtcCount: 0 },
    dtcs: [],
    monitors: { catalyst: { state: "complete", continuous: false } },
    sinceCleared: { distanceKm: 12000, warmups: 255, minutes: 30000, saturated: { distance: false, warmups: true } },
    withMil: { distanceKm: 0, minutes: 0 },
    odometer: { pidKm: null, userKm: 93342 },
    errors,
    complete: true,
  };
}

// A real signed payload, so this also shows the notice needs no new payload field.
const reportFor = (scan: ScanResult) =>
  buildSignedPayload(makeAppraisal({ scan, redFlags: evaluate(scan) }), {
    reportId: "r1",
    issuedAt: scan.finishedAt,
    appVersion: "test",
    units: "metric",
    showOffer: false,
  });

describe("finished scan with a mil error", () => {
  const scan = scanWith([error]);
  const flags = evaluate(scan);

  it("raises the notice and asks for a second scan", () => {
    const flag = flags.find((f) => f.id === "RF-CODES-UNREAD");
    expect(flag?.title).toBe("Some checks couldn't be read");
    expect(flag?.customerText).toContain("Ask for a second scan");
    expect(sellerQuestions(reportFor(scan))).toContain("The trouble codes weren't all read. Can the car be scanned again before you decide?");
  });

  it("never shows the clean-car headline, even for flags stored before the rule", () => {
    for (const list of [flags, []]) {
      expect(scanHeadline(scan, list).customer).toBe(COPY.codesUnread);
      expect(scanHeadline(scan, list).dealer).not.toBe(COPY.cleanCar);
    }
  });

  it("is never high confidence", () => {
    for (const c of [confidenceForScan(scan, flags), confidenceForScan(scan, []), tradeInConfidence(flags, { storedCodes: [], scanComplete: true })]) {
      expect(c.level).toBe("medium");
      expect(c.why).toEqual(["Some checks couldn't be read"]);
    }
  });

  it("doesn't read as no codes on the listing text, the link card or a comparison", () => {
    const report = reportFor(scan);
    const listing = listingSummary(report, "https://example.test/v");
    expect(listing).toContain("some checks couldn't be read");
    expect(listing).not.toContain("no fault codes,");
    const card = linkCard({ status: "verified", payload: report });
    expect(card.facts).toContain("Fault codes not read");
    expect(card.facts).not.toContain("0 fault codes");

    const before = { ...reportFor(scanWith([])), dtcs: { stored: ["P0420"], pending: [], permanent: [] } };
    const change = compareWithReport(before, scan);
    expect(change.goneCodes).toEqual([]);
    expect(change.summary.join(" ")).toContain("Some checks couldn't be read");
    expect(change.summary.join(" ")).not.toContain("no change");

    const proof = repairProof({ ...before, scannedAt: "2026-01-01T00:00:00.000Z" }, report);
    expect(proof.proven).toBe(false);
    expect(proof.goneCodes).toEqual([]);
  });
});

describe("scans the notice leaves alone", () => {
  it("a finished scan with no mil error stays clean", () => {
    for (const scan of [scanWith([]), scanWith([{ ...error, step: "vin" }])]) {
      expect(codesUnread(scan)).toBe(false);
      expect(scanHeadline(scan, evaluate(scan)).customer).toBe(COPY.cleanCar);
    }
  });

  it("an unfinished scan is left to RF-SCAN-INCOMPLETE", () => {
    const ids = evaluate({ ...scanWith([error]), complete: false }).map((f) => f.id);
    expect(ids).toContain("RF-SCAN-INCOMPLETE");
    expect(ids).not.toContain("RF-CODES-UNREAD");
  });
});
