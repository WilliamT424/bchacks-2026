// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/demo/scenarios/route";
import { config } from "@/lib/config";
import { noParams, readBody, request } from "../helpers/api";

const original = config.UNITS;
afterEach(() => Object.assign(config, { UNITS: original }));

async function descriptions(units: "metric" | "imperial"): Promise<string> {
  Object.assign(config, { UNITS: units });
  const res = await GET(request("GET", "/api/demo/scenarios"), noParams);
  return (await readBody<{ scenarios: Array<{ description: string }> }>(res)).scenarios.map((s) => s.description).join(" ");
}

describe("demo car descriptions follow UNITS (#28)", () => {
  it("uses miles in imperial", async () => {
    const text = await descriptions("imperial");
    expect(text).toContain("cleared 9 miles ago");
    expect(text).not.toMatch(/\d km\b/);
  });

  it("keeps km in metric", async () => {
    expect(await descriptions("metric")).toContain("cleared 15 km ago");
  });
});
