// @vitest-environment node
// Protects VIN decode and recall lookup (PLAN.md §12): fixture mode, vPIC mapping, caches, offline fallback.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openDb } from "@/lib/db/client";
import { enrichScan, NOTICES } from "@/lib/enrich/enrich";
import { getRecallLookup, getRecalls } from "@/lib/enrich/recalls";
import { decodeVin, mapVpicResult } from "@/lib/enrich/vpic";
import { ScanResultSchema } from "@/lib/scan/types";
import heroScanJson from "../../fixtures/scans/cleared-jetta.json";

const heroScan = ScanResultSchema.parse(heroScanJson);
const DEMO_VINS = {
  "3VWD17AJ9EM359623": { year: 2014, make: "Volkswagen", model: "Jetta" },
  "1FTFW1EFXCFA27431": { year: 2012, make: "Ford", model: "F-150" },
  "4T1BF1FK8FU918274": { year: 2015, make: "Toyota", model: "Camry" },
  "2HGFC2F55HH512345": { year: 2017, make: "Honda", model: "Civic" },
};

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

function stubFetch(body: unknown, status = 200) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  globalThis.fetch = fn as unknown as typeof fetch;
  return fn;
}

describe("mock mode (NET_MODE=mock)", () => {
  it("decodes every demo VIN from fixtures, marked as fixture data", async () => {
    for (const [vin, expected] of Object.entries(DEMO_VINS)) {
      const vehicle = await decodeVin(vin);
      expect(vehicle).toMatchObject({ ...expected, source: "fixture" });
    }
  });

  it("returns null for a VIN without a fixture", async () => {
    expect(await decodeVin("1HGCM82633A004352")).toBeNull();
  });

  it("returns only FIXTURE- recalls, and none for clean cars", async () => {
    const jetta = await getRecalls({ make: "Volkswagen", model: "Jetta", year: 2014 });
    expect(jetta.length).toBeGreaterThan(0);
    const f150 = await getRecalls({ make: "FORD", model: "F-150", year: 2012 });
    for (const r of [...jetta, ...f150]) {
      expect(r.campaignNumber).toMatch(/^FIXTURE-\d{4}$/);
      expect(r.source).toBe("fixture");
    }
    expect(await getRecalls({ make: "Honda", model: "Civic", year: 2017 })).toEqual([]);
  });

  it("enriches the hero scan without touching the network", async () => {
    const result = await enrichScan(heroScan, null);
    expect(result.vehicle).toMatchObject({ year: 2014, make: "Volkswagen", model: "Jetta" });
    expect(result.recalls[0].campaignNumber).toBe("FIXTURE-0001");
    expect(result.notices).toEqual([]);
  });

  it("keeps a manually entered vehicle and explains a missing VIN", async () => {
    const manual = { year: 2010, make: "Mazda", model: "3", engine: {}, source: "manual" as const };
    expect((await enrichScan(heroScan, manual)).vehicle).toEqual(manual);
    const noVin = { ...heroScan, vin: { value: null, source: null, checkDigitValid: null } };
    expect(await enrichScan(noVin, null)).toEqual({ vehicle: null, recalls: [], notices: [NOTICES.vinMissing] });
  });
});

describe("vPIC mapping", () => {
  it("maps Results[0] and skips empty or 'Not Applicable' values", () => {
    const v = mapVpicResult(
      {
        ModelYear: "2014",
        Make: "MERCEDES-BENZ",
        Model: "C-Class",
        Trim: "",
        Series: "C250",
        DisplacementL: "1.79600000",
        EngineCylinders: "4",
        EngineModel: "Not Applicable",
        FuelTypePrimary: "Gasoline",
      },
      "vpic",
    );
    expect(v).toEqual({
      year: 2014,
      make: "Mercedes-Benz",
      model: "C-Class",
      trim: "C250",
      engine: { displacementL: 1.8, cylinders: 4, code: undefined },
      fuel: "Gasoline",
      drive: undefined,
      body: undefined,
      electrification: undefined,
      source: "vpic",
    });
    expect(mapVpicResult({ ModelYear: "", Make: "BMW", Model: "X3" }, "vpic")).toBeNull();
    expect(mapVpicResult({ ModelYear: "2019", Make: "BMW", Model: "X3" }, "vpic")?.make).toBe("BMW");
  });
});

describe("live mode with a stubbed fetch", () => {
  let handle: ReturnType<typeof openDb>;
  beforeEach(() => {
    handle = openDb(":memory:");
  });

  it("decodes via vPIC once, then serves the VIN from cache", async () => {
    const fetchMock = stubFetch({ Results: [{ ModelYear: "2016", Make: "MAZDA", Model: "CX-5" }] });
    const opts = { mode: "live" as const, db: handle.db };
    expect(await decodeVin("JM3KE4DY0G0123456", opts)).toMatchObject({ make: "Mazda", model: "CX-5", source: "vpic" });
    expect(await decodeVin("JM3KE4DY0G0123456", opts)).toMatchObject({ make: "Mazda" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain("vpic.nhtsa.dot.gov");
  });

  it("explains when vPIC is offline", async () => {
    globalThis.fetch = (async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch;
    const result = await enrichScan(heroScan, null, { mode: "live", db: handle.db });
    expect(result).toEqual({ vehicle: null, recalls: [], notices: [NOTICES.vinOffline] });
  });

  it("caches recalls for 24 h and falls back to a stale cache when the API is down", async () => {
    const fetchMock = stubFetch({
      results: [{ NHTSACampaignNumber: "14V000000", Component: "AIR BAGS", Summary: "s", Consequence: "c", Remedy: "r", ReportReceivedDate: "01/01/2014" }],
    });
    const q = { make: "Mazda", model: "CX-5", year: 2016 };
    const t0 = new Date("2026-11-28T00:00:00Z");
    const first = await getRecalls(q, { mode: "live", db: handle.db, now: t0 });
    expect(first[0]).toMatchObject({ campaignNumber: "14V000000", source: "nhtsa" });
    await getRecalls(q, { mode: "live", db: handle.db, now: new Date("2026-11-28T23:00:00Z") });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    globalThis.fetch = (async () => new Response("down", { status: 503 })) as unknown as typeof fetch;
    const stale = await getRecalls(q, { mode: "live", db: handle.db, now: new Date("2026-11-30T00:00:00Z") });
    expect(stale).toEqual(first);
    // A cached list keeps the time it was fetched from the source.
    const later = await getRecallLookup(q, { mode: "live", db: handle.db, now: new Date("2026-11-30T00:00:00Z") });
    expect(later.checkedAt).toBe(t0.toISOString());
  });

  it("reports recalls offline as a notice, not an error", async () => {
    globalThis.fetch = (async () => new Response("down", { status: 503 })) as unknown as typeof fetch;
    const manual = { year: 2016, make: "Mazda", model: "CX-5", engine: {}, source: "manual" as const };
    const result = await enrichScan(heroScan, manual, { mode: "live", db: handle.db });
    expect(result.notices).toEqual([NOTICES.recallsOffline]);
    expect(result.recalls).toEqual([]);
    expect(result.recallsCheckedAt).toBeUndefined();
  });
});
