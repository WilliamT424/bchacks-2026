// @vitest-environment node
// NHTSA recalls API returning a non-standard body (no results array) must not be cached as [].
// Instead, getRecalls should fall back to a stale cache or throw LookupUnavailableError.

import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod/v4";
import { openDb } from "@/lib/db/client";
import { encodeJson } from "@/lib/db/json";
import { recallCache } from "@/lib/db/schema";
import { getRecalls } from "@/lib/enrich/recalls";
import { LookupUnavailableError } from "@/lib/enrich/http";
import { recallKey } from "@/lib/enrich/fixtures";
import { RecallSchema } from "@/lib/enrich/types";

const RecallListSchema = z.array(RecallSchema);

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

function stubFetch(body: unknown, status = 200) {
  globalThis.fetch = (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
}

describe("recalls: NHTSA returns a non-standard response body (no results key)", () => {
  it("rejects with LookupUnavailableError when there is no cached row", async () => {
    const { db } = openDb(":memory:");
    stubFetch({ error: "vehicle not found" });
    await expect(
      getRecalls({ make: "VW", model: "Jetta", year: 2019 }, { mode: "live", db }),
    ).rejects.toThrow(LookupUnavailableError);
  });

  it("falls back to the stale cache when the API returns a non-standard body", async () => {
    const { db } = openDb(":memory:");
    const recalls = [
      {
        campaignNumber: "STALE-0001",
        component: "Brakes",
        summary: "stale recall one",
        consequence: "c1",
        remedy: "r1",
        reportReceivedDate: "01/01/2019",
        source: "nhtsa" as const,
      },
      {
        campaignNumber: "STALE-0002",
        component: "Airbags",
        summary: "stale recall two",
        consequence: "c2",
        remedy: "r2",
        reportReceivedDate: "02/01/2019",
        source: "nhtsa" as const,
      },
    ];
    const key = recallKey("VW", "Jetta", 2019);
    const now = new Date("2026-11-29T12:00:00Z");
    const staleFetchedAt = new Date("2026-11-28T11:00:00Z").toISOString(); // 25 h before `now`, TTL expired
    db.insert(recallCache)
      .values({ key, json: encodeJson(RecallListSchema, recalls), fetchedAt: staleFetchedAt })
      .run();
    stubFetch({ error: "vehicle not found" });
    const result = await getRecalls({ make: "VW", model: "Jetta", year: 2019 }, { mode: "live", db, now });
    expect(result).toEqual(recalls);
  });
});
