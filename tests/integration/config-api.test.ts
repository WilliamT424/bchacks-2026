// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/config/route";
import { config } from "@/lib/config";
import { noParams, readBody, request } from "../helpers/api";

const original = { CURRENCY: config.CURRENCY, UNITS: config.UNITS, REGION: config.REGION };
afterEach(() => Object.assign(config, original));

describe("GET /api/config", () => {
  it("returns the display settings", async () => {
    Object.assign(config, { CURRENCY: "CAD", UNITS: "metric", REGION: "CA-BC" });
    const res = await GET(request("GET", "/api/config"), noParams);
    expect(res.status).toBe(200);
    expect(await readBody(res)).toEqual({ units: "metric", currency: "CAD", region: "CA-BC" });
  });
});
