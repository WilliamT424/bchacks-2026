// @vitest-environment node
// The mechanic packet (issue #163), built from the demo cars' real scans.
import { beforeEach, describe, expect, it } from "vitest";
import { POST as demoRoute } from "@/app/api/demo/appraisals/route";
import { getAppraisal } from "@/lib/db/appraisals";
import { closeDb } from "@/lib/db/client";
import { buildHandoff, type HandoffInput } from "@/lib/report/handoff";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { noParams, readBody, request } from "../../helpers/api";

beforeEach(() => closeDb());

async function input(scenarioId: string): Promise<HandoffInput> {
  const res = await demoRoute(request("POST", "/api/demo/appraisals", { scenarioId, customerFirstName: "Priya" }), noParams);
  const a = getAppraisal((await readBody<{ id: string }>(res)).id)!;
  return { scan: a.scan!, units: "metric", vehicle: a.vehicle, redFlags: a.redFlags ?? [], recalls: a.recalls };
}

const row = (packet: ReturnType<typeof buildHandoff>, label: string) =>
  packet.measured.flatMap((s) => s.rows).find((r) => r.label === label)?.value;

describe("buildHandoff", () => {
  it("brings the scan together and keeps interpretations apart", async () => {
    const data = await input("cleared-jetta");
    const packet = buildHandoff(data);
    expect(packet.demo).toBe(true);
    expect(packet.capturedAt).toBe(data.scan.finishedAt);
    expect(row(packet, "VIN read from the car")).toBe("3VWD17AJ9EM359623");
    expect(row(packet, "P0420 · Permanent")).toBe("catalytic converter efficiency below normal");
    expect(row(packet, "Odometer (from the car)")).toBe("Not reported");
    expect(packet.interpretations).toEqual(data.redFlags.map((f) => f.title));
    expect(packet.recalls.items[0].source).toBe("Demo data, not a real recall");
    expect(packet.recalls.note).toContain("lookup was not recorded");
    expect(packet.questions.join(" ")).toContain("what would you check to find the cause");
  });

  it("says what is unavailable instead of guessing", async () => {
    const data = await input("cleared-jetta");
    const packet = buildHandoff({
      ...data,
      vehicle: null,
      recalls: null,
      scan: { ...data.scan, dtcs: [], live: {}, complete: false, errors: [{ step: "mil", code: "timeout", message: "No answer" }] },
    });
    expect(row(packet, "Year, make, model")).toBe("Not reported");
    expect(row(packet, "Engine speed")).toBe("Not reported");
    expect(row(packet, "Fault codes")).toBe("None reported (not every check ran)");
    expect(row(packet, "mil")).toBe("No answer");
    expect(packet.recalls).toEqual({ note: "Recalls were not checked.", items: [] });
  });

  it("carries no customer name and accuses nobody, for every demo car", async () => {
    for (const scenarioId of ["cleared-jetta", "misfire-f150", "lean-camry"]) {
      const text = JSON.stringify(buildHandoff(await input(scenarioId)));
      expect(text).not.toContain("Priya");
      expect(text).not.toMatch(new RegExp(`\\b(${BANNED_WORDS.join("|")})\\b`, "i"));
    }
  });
});
