import { describe, it, expect } from "vitest";
import { fetchJson, LookupUnavailableError } from "../../../src/lib/enrich/http";

describe("fetchJson input validation", () => {
  it("throws LookupUnavailableError (not TypeError) for a malformed URL", async () => {
    await expect(fetchJson("not-a-valid-url")).rejects.toThrow(LookupUnavailableError);
  });
});
