// Protects when a handover screen may still call itself live (issue #162).
import { describe, expect, it } from "vitest";
import { handoverScreen, STALE_MS, type HandoverAnswer } from "@/lib/report/handoverView";

const live: HandoverAnswer = {
  state: "live",
  code: "123456",
  secondsLeft: 60,
  reportId: "r",
  summary: {
    vehicle: null,
    vin: null,
    scannedAt: "2026-11-29T00:00:00Z",
    demo: true,
    scanComplete: true,
    selfTests: { complete: 0, total: 0, notFinished: [] },
  },
};

describe("handoverScreen", () => {
  it("is live only while the last answer is recent and not past its end", () => {
    expect(handoverScreen(null, 0)).toBe("checking");
    expect(handoverScreen(live, 0)).toBe("live");
    expect(handoverScreen(live, STALE_MS + 1)).toBe("unconfirmed");
    expect(handoverScreen(live, 60_000)).toBe("expired");
    expect(handoverScreen({ ...live, secondsLeft: 2 }, 2_000)).toBe("expired");
    expect(handoverScreen({ state: "ended" }, 0)).toBe("ended");
  });
});
