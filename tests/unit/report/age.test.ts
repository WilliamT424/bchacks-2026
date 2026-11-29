import { describe, expect, it } from "vitest";
import { reportAge, STALE_AFTER_DAYS } from "@/lib/report/age";

const now = new Date("2026-11-28T12:00:00Z");
const daysAgo = (d: number, extraHours = 0) => new Date(now.getTime() - (d * 24 + extraHours) * 3600_000).toISOString();

describe("reportAge", () => {
  it("says today for a scan under a day old", () => {
    expect(reportAge(daysAgo(0, 5), now)).toEqual({ days: 0, text: "Scanned today. The car may have changed since.", stale: false });
  });

  it("uses singular and plural days", () => {
    expect(reportAge(daysAgo(1), now)?.text).toBe("Scanned 1 day ago. The car may have changed since.");
    expect(reportAge(daysAgo(3, 2), now)?.text).toBe("Scanned 3 days ago. The car may have changed since.");
  });

  it("is not stale at the limit and stale after it", () => {
    expect(reportAge(daysAgo(STALE_AFTER_DAYS), now)?.stale).toBe(false);
    const old = reportAge(daysAgo(STALE_AFTER_DAYS + 1), now);
    expect(old?.stale).toBe(true);
    expect(old?.text).toMatch(/^Scanned 8 days ago\. This report is over a week old/);
  });

  it("treats a future date as today", () => {
    expect(reportAge(new Date(now.getTime() + 3600_000).toISOString(), now)?.days).toBe(0);
  });

  it("returns null for an unreadable date", () => {
    expect(reportAge("not a date", now)).toBeNull();
  });
});
