// @vitest-environment node
import { describe, expect, it } from "vitest";
import f150 from "@/lib/enrich/fixtures/recalls/misfire-f150.json";
import { mapRecalls } from "@/lib/enrich/recalls";
import { linkRecallsToCodes, type RecallText } from "@/lib/rules/recallLinks";

const recall = (summary: string, extra: Partial<RecallText> = {}): RecallText => ({
  campaignNumber: "FIXTURE-0009",
  component: "EXAMPLE COMPONENT (FIXTURE)",
  summary,
  consequence: "",
  ...extra,
});

describe("linkRecallsToCodes", () => {
  it("links the demo F-150 recall that mentions a misfire to its misfire codes only", () => {
    const links = linkRecallsToCodes(mapRecalls(f150, "fixture"), ["P0301", "P0300", "P0301"]);
    expect(links.map((l) => [l.campaignNumber, l.code, l.mentions])).toEqual([
      ["FIXTURE-0002", "P0301", "misfire"],
      ["FIXTURE-0002", "P0300", "misfire"],
    ]);
    expect(links[0]!.quote).toBe("Its text mentions an engine misfire.");
  });

  it("quotes the consequence when that is where the term is", () => {
    const [link] = linkRecallsToCodes([recall("A part may fail.", { consequence: "The catalytic converter may be damaged." })], ["P0420"]);
    expect(link).toMatchObject({ code: "P0420", mentions: "catalytic converter" });
  });

  it("links a notice that names the code itself", () => {
    expect(linkRecallsToCodes([recall("The lamp may light with code P0171.")], ["P0171"])).toHaveLength(1);
  });

  it("finds no link for another system, or for overheating wires", () => {
    const recalls = [recall("The wiring harness may overheat and cause a fire. Fuel vapor may ignite.")];
    expect(linkRecallsToCodes(recalls, ["P0217", "P0442", "P0420"])).toEqual([]);
  });

  it("finds no link without recalls or codes", () => {
    expect(linkRecallsToCodes([], ["P0301"])).toEqual([]);
    expect(linkRecallsToCodes([recall("An engine misfire may occur.")], [])).toEqual([]);
  });
});
