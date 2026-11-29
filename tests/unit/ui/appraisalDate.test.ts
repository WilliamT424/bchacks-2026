// Protects issue #106: same-day appraisals can be told apart by time.
import { describe, expect, it } from "vitest";
import { appraisalDate } from "@/components/appraisalDate";

const now = new Date(2026, 10, 29, 15, 0);
const at = (day: number, hour: number) => new Date(2026, 10, day, hour, 14).toISOString();

describe("appraisalDate", () => {
  it("shows the time for today and yesterday", () => {
    expect(appraisalDate(at(29, 14), now, "en-US")).toMatch(/^Today, 2:14\sPM$/);
    expect(appraisalDate(at(28, 9), now, "en-US")).toMatch(/^Yesterday, 9:14\sAM$/);
  });

  it("shows the date for anything older", () => {
    expect(appraisalDate(at(27, 9), now, "en-US")).toBe("Nov 27, 2026");
  });
});
