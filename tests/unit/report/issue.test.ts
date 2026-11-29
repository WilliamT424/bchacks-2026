// @vitest-environment node
// Covers issueSignedReport (build payload -> sign -> store) and VERIFY_PAGE_PATH. Every external
// dependency is mocked so the test runs fully offline: a dropped showOffer, or a reportId that never
// reaches saveSignedReport, would silently break the /verify page and is caught here.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { issueSignedReport, VERIFY_PAGE_PATH } from "@/lib/report/issue";
import { buildSignedPayload } from "@/lib/report/payload";
import { saveSignedReport } from "@/lib/db/signedReports";
import type { Appraisal } from "@/lib/db/appraisals";

vi.mock("../../../package.json", () => ({
  default: { version: "0.0.1-test" },
}));
vi.mock("@/lib/config", () => ({
  config: { UNITS: { distance: "mi", speed: "mph" } },
}));
vi.mock("@/lib/db/ids", () => ({
  newShareToken: vi.fn(() => "tok-abc123"),
}));
vi.mock("@/lib/report/payload", () => ({
  buildSignedPayload: vi.fn((appraisal: { id: string }, opts: Record<string, unknown>) => ({ ...opts, appraisalId: appraisal.id })),
}));
vi.mock("@/lib/report/sign", () => ({
  signPayload: vi.fn(() => ({ canonical: "CANON", signature: "SIG", kid: "kid-1" })),
}));
vi.mock("@/lib/db/photos", () => ({
  listPhotos: vi.fn(() => []),
}));
vi.mock("@/lib/db/signedReports", () => ({
  saveSignedReport: vi.fn(),
}));

const appraisal = { id: "appr-1" } as Appraisal;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("VERIFY_PAGE_PATH", () => {
  it("is the /verify page", () => {
    expect(VERIFY_PAGE_PATH).toBe("/verify");
  });
});

describe("issueSignedReport", () => {
  it("builds, signs and stores with showOffer true and an explicit now", () => {
    const result = issueSignedReport(appraisal, { showOffer: true, now: new Date("2025-01-15T10:00:00Z") });

    expect(result.reportId).toBe("tok-abc123");
    expect(result.signature).toBe("SIG");
    expect(result.kid).toBe("kid-1");

    expect(buildSignedPayload).toHaveBeenCalledWith(
      appraisal,
      expect.objectContaining({
        showOffer: true,
        issuedAt: "2025-01-15T10:00:00.000Z",
        appVersion: "0.0.1-test",
        reportId: "tok-abc123",
      }),
    );

    expect(saveSignedReport).toHaveBeenCalledWith({
      reportId: "tok-abc123",
      appraisalId: "appr-1",
      canonical: "CANON",
      signature: "SIG",
      kid: "kid-1",
      createdAt: "2025-01-15T10:00:00.000Z",
    });
  });

  it("forwards showOffer false to the payload", () => {
    issueSignedReport(appraisal, { showOffer: false, now: new Date("2025-01-15T10:00:00Z") });

    expect(buildSignedPayload).toHaveBeenCalledWith(appraisal, expect.objectContaining({ showOffer: false }));
  });

  it("uses the current time when now is omitted, and stores the same string as createdAt", () => {
    issueSignedReport(appraisal, { showOffer: true });

    const issuedAt = vi.mocked(buildSignedPayload).mock.calls[0][1].issuedAt;
    expect(issuedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(saveSignedReport).toHaveBeenCalledWith(expect.objectContaining({ createdAt: issuedAt }));
  });

  it("calls through even when appraisal.id is empty (it does not validate)", () => {
    const emptyId = { id: "" } as Appraisal;
    expect(() => issueSignedReport(emptyId, { showOffer: true })).not.toThrow();
    expect(saveSignedReport).toHaveBeenCalledWith(expect.objectContaining({ appraisalId: "" }));
  });
});
