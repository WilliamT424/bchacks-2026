import { describe, expect, it } from "vitest";
import { CODE_STATUS, CODE_STATUS_CAVEAT, reportedStatuses } from "@/lib/rules/codeStatus";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { DtcKindSchema } from "@/lib/scan/types";

describe("code status copy", () => {
  it("explains every status the scan can report", () => {
    expect(Object.keys(CODE_STATUS)).toEqual(DtcKindSchema.options);
    expect(CODE_STATUS.stored.meaning).toContain("confirmed");
    expect(CODE_STATUS.pending.meaning).toContain("has not confirmed");
    expect(CODE_STATUS.permanent.meaning).toContain("can stay after a repair");
  });

  it("claims no failed part and accuses nobody", () => {
    const text = [...Object.values(CODE_STATUS).map((s) => s.meaning), CODE_STATUS_CAVEAT].join(" ");
    expect(CODE_STATUS_CAVEAT).toContain("which part has failed");
    expect(text).not.toMatch(new RegExp(`\\b(${BANNED_WORDS.join("|")})\\b`, "i"));
  });

  it("lists only the statuses that were reported, once, in a fixed order", () => {
    expect(reportedStatuses(["permanent", "stored", "permanent"])).toEqual(["stored", "permanent"]);
    expect(reportedStatuses([])).toEqual([]);
  });
});
